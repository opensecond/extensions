import { useEffect, useMemo, useRef, useState } from "react";
import type { Approval, Issue } from "@opensecond/api-types";
import {
  classifyNeedsRiskTier,
  compareNeedsHorizon,
  formatDecisionFailureReason,
  inferDecisionGate,
  isPendingApprovalState,
  matchesDecisionWeightFilter,
  type DecisionGate,
  type DecisionWeightFilter,
  type NeedsHorizon,
  type RiskTier,
} from "../../needs.js";
import {
  TASKS_MOBILE_ROUTE_IDS,
  openTasksMobileRoute,
  triggerHostHaptic,
  useTasksMobileHost,
  type TasksMobileHostBridge,
} from "../host.js";
import { threadRoomOf } from "../liveWork/agentWork.js";

/** Normalized item rendered in [`NeedsYouScreen`]. */
export interface MobileNeedsItem {
  readonly id: string;
  readonly kind: "approval" | "task";
  readonly title: string;
  readonly question: string;
  readonly context: string | null;
  readonly agentName: string;
  readonly agentRole: string;
  readonly askedAt: string | null;
  readonly horizon: NeedsHorizon;
  readonly gate: DecisionGate;
  readonly tier: RiskTier;
  readonly tierReason: string | null;
  readonly projectId: number | null;
  readonly projectName: string | null;
  readonly options: readonly string[];
  readonly approval?: Approval;
  readonly task?: Issue;
}

interface PendingUndoEntry {
  readonly itemId: string;
  readonly label: string;
  readonly expiresAt: number;
  readonly commit: () => Promise<void>;
}

const WEIGHT_FILTER_OPTIONS: readonly { readonly value: DecisionWeightFilter; readonly label: string }[] = [
  { value: "all", label: "All" },
  { value: "quick", label: "Quick" },
  { value: "choices", label: "Choices" },
  { value: "only-you", label: "Only you" },
];

const UNDO_MS = 5_000;

/** Props for [`NeedsYouScreen`]. */
export interface NeedsYouScreenProps {
  readonly host?: TasksMobileHostBridge;
  readonly initialProjectId?: number | null;
}

/**
 * Full Mobile Needs You triage screen powered by `../needs.js`:
 * - Uses injected `NeedsYouHeader`, `HoldToConfirmButton` (Tier 3 safety gate), and `MintUndoStrip` (5s undo)
 * - Supports Decision-Weight filters (`All`, `Quick`, `Choices`, `Only you`), project chips, and Deck/List modes
 * - Handles both pending `Approval` requests and `waiting` task decisions
 */
export function NeedsYouScreen({ host: hostOverride, initialProjectId = null }: NeedsYouScreenProps) {
  const host = useTasksMobileHost(hostOverride);
  const { ui, theme, state, gone, api } = host;

  const [weightFilter, setWeightFilter] = useState<DecisionWeightFilter>("all");
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(initialProjectId);
  const [viewMode, setViewMode] = useState<"deck" | "list">("deck");
  const [deckIndex, setDeckIndex] = useState(0);
  const [dismissedIds, setDismissedIds] = useState<ReadonlySet<string>>(() => new Set());
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendingUndo, setPendingUndo] = useState<PendingUndoEntry | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const projectNames = useMemo(() => new Map((state?.projects ?? []).map((p) => [p.id, p.name])), [state?.projects]);
  const agentNames = useMemo(() => new Map((state?.agents ?? []).map((a) => [a.id, a.name])), [state?.agents]);

  const allItems = useMemo<MobileNeedsItem[]>(() => {
    const out: MobileNeedsItem[] = [];

    for (const appr of state?.approvals ?? []) {
      if (!isPendingApprovalState(appr.state) || appr.waitsOnOwner === false) continue;
      const gate = inferDecisionGate({ source: "approval", approval: appr });
      const risk = classifyNeedsRiskTier({ source: "approval", gate, approval: appr });
      const agentName = agentNames.get(appr.agent) ?? appr.agent;
      out.push({
        id: `approval:${appr.id}`,
        kind: "approval",
        title: appr.summary || appr.kind,
        question: appr.text?.trim() || appr.summary || "Approve this action?",
        context: appr.target ?? null,
        agentName,
        agentRole: appr.agent === "main" ? "lead" : "builder",
        askedAt: appr.createdAt ?? null,
        horizon: risk.tier === 3 ? "blocking" : "today",
        gate,
        tier: risk.tier,
        tierReason: risk.reason,
        projectId: null,
        projectName: null,
        options: ["Approve", "Reject"],
        approval: appr,
      });
    }

    for (const issue of state?.issues ?? []) {
      if (issue.kind === "finding" || gone.has(issue.id)) continue;
      if (issue.status !== "waiting" && issue.live?.state !== "waiting") continue;
      const gate = inferDecisionGate({
        source: "task",
        decision: issue.decision ?? null,
        title: issue.title,
      });
      const risk = classifyNeedsRiskTier({
        source: "task",
        gate,
        title: issue.title,
        decision: issue.decision ?? null,
      });
      const options = issue.decision?.choices?.length
        ? issue.decision.choices.map((c) => c.label)
        : issue.decision?.options?.length
          ? issue.decision.options
          : ["Continue"];
      const agentName = (issue.assigneeAgentId ? agentNames.get(issue.assigneeAgentId) : undefined) ?? issue.agent ?? "Assistant";

      out.push({
        id: `task:${issue.id}`,
        kind: "task",
        title: issue.title,
        question: issue.decision?.question?.trim() || issue.action?.trim() || issue.title,
        context: issue.decision?.context?.trim() ?? (issue.pid != null ? (projectNames.get(issue.pid) ?? null) : null),
        agentName,
        agentRole: issue.assigneeAgentId === "main" ? "lead" : "builder",
        askedAt: issue.decision?.asked ?? issue.updated ?? null,
        horizon: issue.today ? "today" : "week",
        gate,
        tier: risk.tier,
        tierReason: risk.reason,
        projectId: issue.pid ?? null,
        projectName: issue.pid != null ? (projectNames.get(issue.pid) ?? issue.project ?? null) : null,
        options,
        task: issue,
      });
    }

    return out.sort((a, b) => compareNeedsHorizon(a.horizon, b.horizon) || b.tier - a.tier);
  }, [state?.approvals, state?.issues, gone, agentNames, projectNames]);

  const visibleItems = useMemo(
    () =>
      allItems.filter((item) => {
        if (dismissedIds.has(item.id)) return false;
        if (selectedProjectId !== null && item.projectId !== selectedProjectId) return false;
        return matchesDecisionWeightFilter(item, weightFilter);
      }),
    [allItems, dismissedIds, selectedProjectId, weightFilter],
  );

  const projectPills = useMemo(() => {
    const seen = new Map<number, string>();
    for (const item of allItems) {
      if (item.projectId != null && item.projectName) {
        seen.set(item.projectId, item.projectName);
      }
    }
    return [...seen.entries()].map(([id, name]) => ({ id, name }));
  }, [allItems]);

  useEffect(() => {
    if (!pendingUndo) return undefined;
    const id = setInterval(() => setNowMs(Date.now()), 250);
    return () => clearInterval(id);
  }, [pendingUndo]);

  useEffect(
    () => () => {
      if (undoTimerRef.current !== null) clearTimeout(undoTimerRef.current);
    },
    [],
  );

  const executeApproval = async (approval: Approval, decision: "approve" | "reject"): Promise<void> => {
    if (host.onDecideApproval) {
      await host.onDecideApproval(approval.id, decision);
    } else {
      await host.http.post(`/api/approvals/${encodeURIComponent(String(approval.id))}/${decision}`, {});
    }
    await host.refreshState?.();
  };

  const executeTaskChoice = async (task: Issue, choice: string): Promise<void> => {
    const threadRoom = state ? threadRoomOf(task, state) : (task.threadRoom ?? null);
    if (host.onPickDecision) {
      await host.onPickDecision(
        {
          question: task.decision?.question ?? task.title,
          options: task.decision?.options ?? [choice],
          taskId: task.id,
          threadId: threadRoom,
        },
        choice,
      );
    } else {
      await api.tasks.message(task.id, { text: choice }, threadRoom);
    }
    await host.refreshState?.();
  };

  const flushPendingUndo = (): void => {
    if (undoTimerRef.current !== null) {
      clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    if (pendingUndo) {
      const entry = pendingUndo;
      setPendingUndo(null);
      entry.commit().catch((err: unknown) => {
        const info = formatDecisionFailureReason(err);
        setError(info.message);
        setDismissedIds((cur) => {
          const next = new Set(cur);
          next.delete(entry.itemId);
          return next;
        });
      });
    }
  };

  const scheduleUndoableAction = (item: MobileNeedsItem, label: string, commit: () => Promise<void>): void => {
    flushPendingUndo();
    setError(null);
    triggerHostHaptic(host, "select");
    setDismissedIds((cur) => new Set([...cur, item.id]));
    const expiresAt = Date.now() + UNDO_MS;
    const entry: PendingUndoEntry = { itemId: item.id, label, expiresAt, commit };
    setPendingUndo(entry);
    setNowMs(Date.now());
    undoTimerRef.current = setTimeout(() => {
      undoTimerRef.current = null;
      setPendingUndo(null);
      commit().catch((err: unknown) => {
        const info = formatDecisionFailureReason(err);
        setError(info.message);
        setDismissedIds((cur) => {
          const next = new Set(cur);
          next.delete(item.id);
          return next;
        });
      });
    }, UNDO_MS);
  };

  const handleUndo = (): void => {
    if (!pendingUndo) return;
    if (undoTimerRef.current !== null) {
      clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    const itemId = pendingUndo.itemId;
    setPendingUndo(null);
    setDismissedIds((cur) => {
      const next = new Set(cur);
      next.delete(itemId);
      return next;
    });
  };

  const commitImmediately = (item: MobileNeedsItem, action: () => Promise<void>): void => {
    if (busyId) return;
    setBusyId(item.id);
    setError(null);
    triggerHostHaptic(host, "success");
    action()
      .then(() => {
        setDismissedIds((cur) => new Set([...cur, item.id]));
      })
      .catch((err: unknown) => {
        const info = formatDecisionFailureReason(err);
        setError(info.message);
      })
      .finally(() => setBusyId(null));
  };

  const renderCard = (item: MobileNeedsItem) => {
    const isBusy = busyId === item.id;
    return (
      <ui.Card
        key={item.id}
        testID={`needs-card-${item.id}`}
        style={{
          padding: theme.spacing.md,
          borderRadius: theme.radius.lg,
          borderWidth: 1,
          borderColor: item.tier === 3 ? theme.warm.sunLine : theme.colors.borderDefault,
          backgroundColor: theme.colors.surface,
          gap: theme.spacing.sm,
        }}
      >
        <ui.NeedsYouHeader
          agentName={item.agentName}
          role={item.agentRole}
          context={item.context ?? item.projectName}
          askedAt={item.askedAt}
        />

        <ui.Text variant="headline" weight="600">
          {item.question}
        </ui.Text>
        {item.title !== item.question ? (
          <ui.Text variant="footnote" tone="secondary">
            {item.title}
          </ui.Text>
        ) : null}

        {item.tierReason ? <ui.Chip label={item.tierReason} tone="warn" /> : null}

        {item.kind === "approval" && item.approval ? (
          <ui.View style={{ gap: theme.spacing.sm, marginTop: theme.spacing.xs }}>
            {item.tier === 3 ? (
              <ui.HoldToConfirmButton
                testID={`needs-hold-approve-${item.approval.id}`}
                label="Hold to approve"
                loading={isBusy}
                disabled={isBusy}
                hint={item.tierReason ?? "Press and hold to confirm this high-stakes action"}
                onConfirm={() => commitImmediately(item, () => executeApproval(item.approval!, "approve"))}
              />
            ) : (
              <ui.Button
                testID={`needs-approve-${item.approval.id}`}
                label="Approve"
                variant="primary"
                block
                disabled={isBusy}
                onPress={() => scheduleUndoableAction(item, `Approved · ${item.title}`, () => executeApproval(item.approval!, "approve"))}
              />
            )}
            <ui.Button
              testID={`needs-reject-${item.approval.id}`}
              label="Reject"
              variant="secondary"
              block
              disabled={isBusy}
              onPress={() => scheduleUndoableAction(item, `Rejected · ${item.title}`, () => executeApproval(item.approval!, "reject"))}
            />
          </ui.View>
        ) : item.task ? (
          <ui.View style={{ gap: theme.spacing.xs, marginTop: theme.spacing.xs }}>
            {item.tier === 3 && item.options[0] ? (
              <ui.HoldToConfirmButton
                testID={`needs-hold-task-${item.task.id}`}
                label={`Hold for "${item.options[0]}"`}
                loading={isBusy}
                disabled={isBusy}
                hint={item.tierReason ?? "Press and hold to confirm"}
                onConfirm={() => commitImmediately(item, () => executeTaskChoice(item.task!, item.options[0]!))}
              />
            ) : (
              item.options.map((opt, idx) => (
                <ui.Button
                  key={`${opt}-${idx}`}
                  testID={`needs-choice-${item.task!.id}-${idx}`}
                  label={opt}
                  variant={idx === 0 ? "primary" : "secondary"}
                  block
                  disabled={isBusy}
                  onPress={() => scheduleUndoableAction(item, `Chose "${opt}"`, () => executeTaskChoice(item.task!, opt))}
                />
              ))
            )}
            <ui.Button
              label="Open details"
              variant="plain"
              onPress={() => {
                const threadRoom = state ? threadRoomOf(item.task!, state) : (item.task!.threadRoom ?? null);
                if (host.onOpenTask) host.onOpenTask(item.task!.id, threadRoom);
                else openTasksMobileRoute(host, TASKS_MOBILE_ROUTE_IDS.taskDetail, { id: item.task!.id, threadRoom });
              }}
            />
          </ui.View>
        ) : null}
      </ui.Card>
    );
  };

  const clampedDeckIndex = Math.min(deckIndex, Math.max(0, visibleItems.length - 1));
  const currentDeckItem = visibleItems[clampedDeckIndex];
  const remainingSec = pendingUndo ? Math.max(1, (pendingUndo.expiresAt - nowMs) / 1000) : 0;

  return (
    <ui.Screen testID="mobile-needs-you-screen" scroll>
      <ui.View style={{ gap: theme.spacing.md }}>
        {/* Header controls: count + Deck/List switch */}
        <ui.View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: theme.spacing.sm }}>
          <ui.Text variant="headline" weight="700">
            {`Needs you · ${visibleItems.length}`}
          </ui.Text>
          <ui.Chip
            testID="needs-mode-toggle"
            label={viewMode === "deck" ? "List view" : "Deck view"}
            icon={viewMode === "deck" ? "list-outline" : "albums-outline"}
            onPress={() => setViewMode((m) => (m === "deck" ? "list" : "deck"))}
          />
        </ui.View>

        {/* Decision-weight filter */}
        <ui.Segmented
          options={WEIGHT_FILTER_OPTIONS}
          value={weightFilter}
          onChange={(next) => {
            setWeightFilter(next as DecisionWeightFilter);
            setDeckIndex(0);
          }}
          accessibilityLabel="Needs filter"
        />

        {/* Project filter chips */}
        {projectPills.length > 0 ? (
          <ui.ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ flexDirection: "row", gap: theme.spacing.xs }}
          >
            <ui.Chip label="All projects" selected={selectedProjectId === null} onPress={() => setSelectedProjectId(null)} />
            {projectPills.map((p) => (
              <ui.Chip
                key={p.id}
                label={p.name}
                selected={selectedProjectId === p.id}
                onPress={() => setSelectedProjectId((cur) => (cur === p.id ? null : p.id))}
              />
            ))}
          </ui.ScrollView>
        ) : null}

        {/* Warm mint 5s undo strip */}
        {pendingUndo ? <ui.MintUndoStrip label={pendingUndo.label} remainingSec={remainingSec} onUndo={handleUndo} /> : null}

        {error ? (
          <ui.Text variant="footnote" tone="danger">
            {error}
          </ui.Text>
        ) : null}

        {visibleItems.length === 0 ? (
          <ui.Card
            testID="needs-you-empty"
            style={{
              padding: theme.spacing.lg,
              borderRadius: theme.radius.lg,
              borderWidth: 1,
              borderColor: theme.colors.borderDefault,
              backgroundColor: theme.colors.surface,
              alignItems: "center",
              gap: theme.spacing.xs,
            }}
          >
            <ui.Icon name="checkmark-circle-outline" size={28} color={theme.colors.done} />
            <ui.Text variant="headline">Nothing waiting on you</ui.Text>
            <ui.Text variant="footnote" tone="secondary" align="center">
              All approvals and agent questions are clear.
            </ui.Text>
          </ui.Card>
        ) : viewMode === "deck" && currentDeckItem ? (
          <ui.View style={{ gap: theme.spacing.sm }}>
            {renderCard(currentDeckItem)}
            {visibleItems.length > 1 ? (
              <ui.View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                <ui.Button
                  label="Previous"
                  variant="secondary"
                  disabled={clampedDeckIndex <= 0}
                  onPress={() => setDeckIndex((i) => Math.max(0, i - 1))}
                />
                <ui.Text variant="footnote" tone="secondary">
                  {`${clampedDeckIndex + 1} of ${visibleItems.length}`}
                </ui.Text>
                <ui.Button
                  label="Next"
                  variant="secondary"
                  disabled={clampedDeckIndex >= visibleItems.length - 1}
                  onPress={() => setDeckIndex((i) => Math.min(visibleItems.length - 1, i + 1))}
                />
              </ui.View>
            ) : null}
          </ui.View>
        ) : (
          <ui.View style={{ gap: theme.spacing.sm }}>{visibleItems.map(renderCard)}</ui.View>
        )}
      </ui.View>
    </ui.Screen>
  );
}

export default NeedsYouScreen;
