import { useCallback, useEffect, useMemo, useState } from "react";
import type { AssignmentRole, CheckKind, ThreadDetail, WorkStatus } from "@opensecond/api-types";
import {
  PR5_BOARD_STAGES,
  PR5_STAGE_LABELS,
  buildWorkItemMetaIndex,
  extractWorkItemDetailFromThreadDetail,
  projectPr5IssueDetail,
  type Pr5AmberBoxButton,
} from "../../work-items.js";
import { triggerHostHaptic, useTasksMobileHost, type TasksMobileHostBridge, type TasksMobileSheetAction } from "../host.js";
import { WorkItemGlyphBadge } from "./IssuesBoardScreen.js";

/** Props for [`IssueDetailScreen`]. */
export interface IssueDetailScreenProps {
  readonly threadId: number;
  readonly issueKey?: string;
  readonly spaceId?: number | null;
  readonly hostRoomId?: number;
  readonly host?: TasksMobileHostBridge;
}

type ModalKind =
  | null
  | { readonly kind: "ask_changes" }
  | { readonly kind: "add_check" }
  | { readonly kind: "waive_check"; readonly targetThreadId: number; readonly checkId: number; readonly label: string }
  | { readonly kind: "assign" }
  | { readonly kind: "add_relation" }
  | { readonly kind: "link_pr" }
  | { readonly kind: "stage" };

function parsePrReference(raw: string): { readonly repo: string; readonly number: number; readonly externalUri?: string } | null {
  const trimmed = raw.trim();
  const urlMatch = /^https?:\/\/github\.com\/([^/\s]+\/[^/\s]+)\/pull\/(\d+)/i.exec(trimmed);
  if (urlMatch?.[1] && urlMatch[2]) {
    const num = Number(urlMatch[2]);
    if (Number.isSafeInteger(num) && num > 0) return { repo: urlMatch[1], number: num, externalUri: trimmed };
  }
  const refMatch = /^(?:github:)?([^#\s]+\/[^#\s]+)#(\d+)$/i.exec(trimmed);
  if (refMatch?.[1] && refMatch[2]) {
    const num = Number(refMatch[2]);
    if (Number.isSafeInteger(num) && num > 0) return { repo: refMatch[1], number: num };
  }
  return null;
}

const CHECK_KINDS: readonly { readonly value: CheckKind; readonly label: string }[] = [
  { value: "artifact_attached", label: "Artifact" },
  { value: "owner_accepted", label: "Owner OK" },
  { value: "custom", label: "Custom" },
];

/**
 * Full Mobile Issue Detail screen powered by `../work-items.js`:
 * stage bar & stage transitions, amber owner action box (Accept / Ask changes / Pick choice / Cancel),
 * finish-line parts & proof checks (add / waive / pass / delete), assignments, relations, PR linking,
 * revert-before-ship, inline message composer, and open thread chat.
 */
export function IssueDetailScreen({ threadId, issueKey, host: hostOverride }: IssueDetailScreenProps) {
  const host = useTasksMobileHost(hostOverride);
  const { ui, theme, state, api } = host;

  const [thread, setThread] = useState<ThreadDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const [menuOpen, setMenuOpen] = useState(false);
  const [modal, setModal] = useState<ModalKind>(null);
  const [draftText, setDraftText] = useState("");
  const [messageText, setMessageText] = useState("");
  const [sendingMsg, setSendingMsg] = useState(false);

  const [assignAgentId, setAssignAgentId] = useState("");
  const [assignRole, setAssignRole] = useState<AssignmentRole>("contributor");
  const [checkKind, setCheckKind] = useState<CheckKind>("artifact_attached");
  const [checkLabel, setCheckLabel] = useState("");
  const [relationTarget, setRelationTarget] = useState("");
  const [relationKind, setRelationKind] = useState<"depends_on" | "regression_of">("depends_on");
  const [prUrl, setPrUrl] = useState("");

  const reload = useCallback(() => {
    setRefreshTick((t) => t + 1);
    host.refreshState?.().catch(() => undefined);
  }, [host]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    api.workItems
      .getThread(threadId, { signal: controller.signal })
      .then((res) => setThread(res))
      .catch((err: unknown) => {
        if (!controller.signal.aborted) {
          setError(err instanceof Error ? err.message : "Could not load issue details");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [api, threadId, refreshTick]);

  const detail = useMemo(() => (thread ? extractWorkItemDetailFromThreadDetail(thread) : null), [thread]);
  const metaIndex = useMemo(
    () =>
      buildWorkItemMetaIndex({
        threads: thread ? [thread] : [],
        issues: state?.issues ?? null,
        rooms: state?.rooms ?? null,
      }),
    [thread, state?.issues, state?.rooms],
  );
  const view = useMemo(() => {
    if (!detail) return null;
    const meta = metaIndex.byThreadId.get(detail.threadId) ?? metaIndex.byKey.get(detail.key.toLowerCase());
    return projectPr5IssueDetail(detail, meta);
  }, [detail, metaIndex]);

  const enabledAgents = useMemo(() => (state?.agents ?? []).filter((a) => a.enabled), [state?.agents]);
  const taskId = thread?.work?.taskId ?? null;

  const runMutation = (fn: () => Promise<unknown>, successNote?: string): void => {
    if (busy) return;
    setBusy(true);
    setError(null);
    fn()
      .then(() => {
        triggerHostHaptic(host, "success");
        if (successNote) host.hostUi.notify({ title: successNote, tone: "success" });
        setModal(null);
        reload();
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Action failed");
      })
      .finally(() => setBusy(false));
  };

  const handleAmberButton = (btn: Pr5AmberBoxButton): void => {
    if (!detail) return;
    if (btn.action === "accept") {
      runMutation(() => api.workItems.accept(threadId, {}), "Accepted");
      return;
    }
    if (btn.action === "ask_changes") {
      setDraftText("");
      setModal({ kind: "ask_changes" });
      return;
    }
    if (btn.action === "cancel_issue") {
      runMutation(() => api.workItems.transitionStage(threadId, { stage: "canceled", reason: "Canceled by owner" }), "Issue canceled");
      return;
    }
    if (btn.action === "pick_choice" && btn.choice) {
      const choice = btn.choice;
      const hasPendingOwnerCheck = detail.proofChecks.some((c) => c.kind === "owner_accepted" && c.status === "pending");
      runMutation(async () => {
        if (taskId != null) {
          await api.tasks.message(taskId, { text: choice }, threadId);
        } else {
          await host.http.post(`/api/threads/${encodeURIComponent(String(threadId))}/messages`, { text: choice });
        }
        if (hasPendingOwnerCheck) {
          await api.workItems.accept(threadId, { note: choice });
        }
      }, "Answer sent");
    }
  };

  const handleSendMessage = (): void => {
    const clean = messageText.trim();
    if (!clean || sendingMsg) return;
    setSendingMsg(true);
    setError(null);
    const send =
      taskId != null
        ? api.tasks.message(taskId, { text: clean }, threadId)
        : host.http.post(`/api/threads/${encodeURIComponent(String(threadId))}/messages`, { text: clean });
    send
      .then(() => {
        setMessageText("");
        reload();
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Could not send message");
      })
      .finally(() => setSendingMsg(false));
  };

  const openThreadChat = (): void => {
    if (host.onOpenThread) {
      host.onOpenThread(threadId, { push: true });
      return;
    }
    host.navigation.openRoute("Chat", { room: threadId });
  };

  const menuActions: readonly TasksMobileSheetAction[] = [
    { label: "Change stage", icon: "swap-horizontal-outline", onPress: () => setModal({ kind: "stage" }) },
    {
      label: "Assign lead or helper",
      icon: "person-add-outline",
      onPress: () => {
        setAssignAgentId(enabledAgents[0]?.id ?? "");
        setModal({ kind: "assign" });
      },
    },
    {
      label: "Add proof check",
      icon: "checkmark-circle-outline",
      onPress: () => {
        setCheckLabel("");
        setModal({ kind: "add_check" });
      },
    },
    {
      label: "Link dependency or regression",
      icon: "git-branch-outline",
      onPress: () => {
        setRelationTarget("");
        setModal({ kind: "add_relation" });
      },
    },
    {
      label: "Link pull request",
      icon: "git-pull-request-outline",
      onPress: () => {
        setPrUrl("");
        setModal({ kind: "link_pr" });
      },
    },
    ...(detail?.stage === "done"
      ? [
          {
            label: "Revert before ship",
            icon: "arrow-undo-outline",
            onPress: () =>
              runMutation(() => api.workItems.revertBeforeShip(threadId, { reason: "Reverted from Mobile" }), "Moved back to review"),
          },
        ]
      : []),
    { label: "Open thread chat", icon: "chatbubble-outline", onPress: openThreadChat },
    ...(view?.canCancel
      ? [
          {
            label: "Cancel issue",
            icon: "close-circle-outline",
            destructive: true,
            dividerBefore: true,
            onPress: () =>
              runMutation(() => api.workItems.transitionStage(threadId, { stage: "canceled", reason: "Canceled by owner" }), "Canceled"),
          },
        ]
      : []),
  ];

  const stageActions: readonly TasksMobileSheetAction[] = PR5_BOARD_STAGES.map((st) => ({
    label: PR5_STAGE_LABELS[st],
    onPress: () => {
      const targetStage: WorkStatus = st;
      runMutation(
        () => api.workItems.transitionStage(threadId, { stage: targetStage, ...(targetStage === "done" ? { manualClose: true } : {}) }),
        `Moved to ${PR5_STAGE_LABELS[st]}`,
      );
    },
  }));

  return (
    <ui.Screen testID={`mobile-issue-detail-${threadId}`} scroll refreshing={loading} onRefresh={reload}>
      <ui.View style={{ gap: theme.spacing.md }}>
        {/* Header bar */}
        <ui.View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: theme.spacing.sm }}>
          <ui.StageTag word={view?.key ?? issueKey ?? `#${threadId}`} />
          <ui.View style={{ flexDirection: "row", alignItems: "center", gap: theme.spacing.xs }}>
            <ui.Button label="Chat" icon="chatbubble-outline" variant="secondary" onPress={openThreadChat} />
            <ui.Button testID="issue-detail-actions-btn" label="Actions" variant="secondary" onPress={() => setMenuOpen(true)} />
          </ui.View>
        </ui.View>

        {loading && !view ? (
          <ui.Text tone="secondary">Loading issue…</ui.Text>
        ) : !view || !detail ? (
          <ui.View style={{ gap: theme.spacing.sm }}>
            <ui.Text tone="secondary">{error ?? "No finish-line details are saved yet."}</ui.Text>
            <ui.Button label="Retry" variant="secondary" onPress={reload} />
          </ui.View>
        ) : (
          <>
            {/* 4-step stage bar */}
            <ui.View testID="mobile-issue-stage-bar" style={{ flexDirection: "row", gap: 6 }}>
              {PR5_BOARD_STAGES.map((st, idx) => {
                const filled = view.stageIndex >= 0 && idx <= view.stageIndex;
                const current = idx === view.stageIndex;
                const barColor =
                  view.stageBarTone === "verified_done" ? theme.colors.done : filled ? theme.colors.text : theme.colors.border;
                return (
                  <ui.View key={st} style={{ flex: 1, gap: 4 }}>
                    <ui.View style={{ height: 4, borderRadius: 2, backgroundColor: barColor }} />
                    <ui.Text
                      numberOfLines={1}
                      style={{
                        fontSize: 11,
                        fontWeight: current ? "600" : "500",
                        color: current ? theme.colors.text : theme.colors.textTertiary,
                      }}
                    >
                      {PR5_STAGE_LABELS[st]}
                    </ui.Text>
                  </ui.View>
                );
              })}
            </ui.View>

            <ui.Text variant="title" weight="700">
              {view.title}
            </ui.Text>

            {/* Amber needs-you action box */}
            {view.amberBox ? (
              <ui.View
                testID="mobile-issue-amber-box"
                style={{
                  borderWidth: 1,
                  borderRadius: theme.radius.lg,
                  padding: theme.spacing.md,
                  gap: theme.spacing.sm,
                  backgroundColor: theme.warm.sunFill,
                  borderColor: theme.warm.sunLine,
                }}
              >
                <ui.Text style={{ fontSize: 15, fontWeight: "600", color: theme.warm.waitingInk }}>{view.amberBox.title}</ui.Text>
                {view.amberBox.body ? <ui.Text style={{ fontSize: 14, color: theme.colors.text }}>{view.amberBox.body}</ui.Text> : null}
                <ui.View style={{ flexDirection: "row", flexWrap: "wrap", gap: theme.spacing.sm }}>
                  {view.amberBox.buttons.map((btn) => {
                    const isPrimary = !view.amberBox?.equalWeight && btn.kind === "primary";
                    return (
                      <ui.Button
                        key={btn.id}
                        testID={`mobile-issue-amber-btn-${btn.id}`}
                        label={btn.label}
                        variant={isPrimary ? "primary" : "secondary"}
                        disabled={busy}
                        onPress={() => handleAmberButton(btn)}
                      />
                    );
                  })}
                </ui.View>
              </ui.View>
            ) : view.sentence ? (
              <ui.Text tone="secondary">
                <ui.Text weight="600">{view.sentence.bold}</ui.Text>
                {` ${view.sentence.rest}`}
              </ui.Text>
            ) : null}

            {/* Finish-line parts */}
            {view.parts.length > 0 ? (
              <ui.Section title="Finish line" count={view.parts.length}>
                {view.parts.map((part) => (
                  <ui.ListRow
                    key={part.threadId}
                    testID={`mobile-issue-part-${part.threadId}`}
                    title={part.title}
                    subtitle={part.subtitle}
                    trailing={<WorkItemGlyphBadge ui={ui} state={part.cornerGlyph ?? "hollow"} size={16} />}
                  />
                ))}
              </ui.Section>
            ) : null}

            {/* Proof checks */}
            {detail.proofChecks.length > 0 ? (
              <ui.Section title="Proof checks" count={detail.proofChecks.length}>
                {detail.proofChecks.map((check) => {
                  const glyph =
                    check.status === "passed" ? "ok" : check.status === "failed" ? "bad" : check.status === "waived" ? "x" : "hollow";
                  return (
                    <ui.ListRow
                      key={check.id}
                      testID={`mobile-issue-check-${check.id}`}
                      title={check.label}
                      subtitle={`${check.kind} · ${check.status}${check.required ? "" : " (optional)"}`}
                      trailing={<WorkItemGlyphBadge ui={ui} state={glyph} size={16} />}
                      onPress={
                        check.status === "pending" || check.status === "failed"
                          ? () => {
                              setDraftText("");
                              setModal({ kind: "waive_check", targetThreadId: threadId, checkId: check.id, label: check.label });
                            }
                          : undefined
                      }
                    />
                  );
                })}
              </ui.Section>
            ) : null}

            {/* Assignments */}
            <ui.Section title="Assignments">
              {detail.lead ? (
                <ui.ListRow icon="person-circle-outline" title={detail.lead.displayName} subtitle="Lead" />
              ) : (
                <ui.ListRow
                  icon="person-add-outline"
                  title="No lead assigned"
                  subtitle="Tap to assign a lead or helper"
                  onPress={() => {
                    setAssignAgentId(enabledAgents[0]?.id ?? "");
                    setModal({ kind: "assign" });
                  }}
                />
              )}
              {(detail.helpers ?? []).map((helper) => (
                <ui.ListRow
                  key={helper.id}
                  icon="people-outline"
                  title={helper.displayName}
                  subtitle={helper.role}
                  onLongPress={() => runMutation(() => api.workItems.removeAssignment(threadId, helper.id), "Removed assignment")}
                />
              ))}
            </ui.Section>

            {/* Build / regression provenance chips */}
            {view.buildChip || view.regressionChip ? (
              <ui.View style={{ flexDirection: "row", flexWrap: "wrap", gap: theme.spacing.xs }}>
                {view.buildChip ? <ui.Chip label={view.buildChip.label} tone={view.buildChip.isShipped ? "success" : "neutral"} /> : null}
                {view.regressionChip ? <ui.Chip label={view.regressionChip.label} tone="warn" /> : null}
              </ui.View>
            ) : null}

            {/* Finish row / manual close */}
            <ui.Card
              style={{
                padding: theme.spacing.md,
                borderRadius: theme.radius.lg,
                borderWidth: 1,
                borderColor: theme.colors.borderDefault,
                backgroundColor: theme.colors.surface,
                gap: theme.spacing.sm,
              }}
            >
              <ui.View style={{ flexDirection: "row", alignItems: "center", gap: theme.spacing.sm }}>
                <WorkItemGlyphBadge ui={ui} state={view.finishRow.glyph} size={18} />
                <ui.View style={{ flex: 1 }}>
                  <ui.Text weight="600">{view.finishRow.title}</ui.Text>
                  <ui.Text variant="footnote" tone="secondary">
                    {view.finishRow.subtitle}
                  </ui.Text>
                </ui.View>
              </ui.View>
              {view.finishRow.showCloseByHand ? (
                <ui.Button
                  testID="issue-detail-manual-close"
                  label="Close by hand"
                  variant="secondary"
                  disabled={busy}
                  onPress={() =>
                    runMutation(
                      () => api.workItems.transitionStage(threadId, { stage: "done", manualClose: true, reason: "Closed by owner" }),
                      "Issue closed",
                    )
                  }
                />
              ) : null}
            </ui.Card>

            {/* Inline thread composer */}
            <ui.View style={{ flexDirection: "row", alignItems: "center", gap: theme.spacing.sm }}>
              <ui.TextInput
                testID="issue-detail-composer"
                value={messageText}
                onChangeText={setMessageText}
                placeholder={view.composerPlaceholder}
                placeholderTextColor={theme.colors.textTertiary}
                returnKeyType="send"
                onSubmitEditing={handleSendMessage}
                style={{
                  flex: 1,
                  fontSize: 15,
                  paddingHorizontal: 14,
                  paddingVertical: 10,
                  borderRadius: theme.radius.pill,
                  borderWidth: 1,
                  borderColor: theme.colors.borderDefault,
                  backgroundColor: theme.colors.surface,
                  color: theme.colors.text,
                }}
              />
              <ui.Button
                testID="issue-detail-send"
                label="Send"
                loading={sendingMsg}
                disabled={sendingMsg || messageText.trim() === ""}
                onPress={handleSendMessage}
              />
            </ui.View>
          </>
        )}

        {error ? (
          <ui.Text variant="footnote" tone="danger">
            {error}
          </ui.Text>
        ) : null}
      </ui.View>

      <ui.ActionSheet visible={menuOpen} title={view?.key ?? "Issue actions"} actions={menuActions} onClose={() => setMenuOpen(false)} />
      <ui.ActionSheet visible={modal?.kind === "stage"} title="Move to stage" actions={stageActions} onClose={() => setModal(null)} />

      {/* Ask for changes sheet */}
      <ui.Sheet visible={modal?.kind === "ask_changes"} title="Ask for changes" onClose={() => setModal(null)}>
        <ui.View style={{ gap: theme.spacing.sm }}>
          <ui.TextInput
            value={draftText}
            onChangeText={setDraftText}
            multiline
            placeholder="Describe what needs to change…"
            placeholderTextColor={theme.colors.textTertiary}
            style={{
              minHeight: 80,
              borderWidth: 1,
              borderColor: theme.colors.borderDefault,
              borderRadius: theme.radius.md,
              padding: 12,
              fontSize: 15,
              color: theme.colors.text,
            }}
          />
          <ui.Button
            label="Send feedback"
            loading={busy}
            disabled={busy || draftText.trim() === ""}
            onPress={() =>
              runMutation(async () => {
                await api.workItems.transitionStage(threadId, { stage: "working", reason: draftText.trim() });
                if (taskId != null) await api.tasks.message(taskId, { text: draftText.trim() }, threadId);
              }, "Requested changes")
            }
          />
        </ui.View>
      </ui.Sheet>

      {/* Add check sheet */}
      <ui.Sheet visible={modal?.kind === "add_check"} title="Add proof check" onClose={() => setModal(null)}>
        <ui.View style={{ gap: theme.spacing.sm }}>
          <ui.Segmented
            options={CHECK_KINDS}
            value={checkKind}
            onChange={(next) => setCheckKind(next as CheckKind)}
            accessibilityLabel="Check kind"
          />
          <ui.TextInput
            value={checkLabel}
            onChangeText={setCheckLabel}
            placeholder="What proves this is done?"
            placeholderTextColor={theme.colors.textTertiary}
            style={{
              borderWidth: 1,
              borderColor: theme.colors.borderDefault,
              borderRadius: theme.radius.md,
              padding: 12,
              fontSize: 15,
              color: theme.colors.text,
            }}
          />
          <ui.Button
            label="Add check"
            loading={busy}
            disabled={busy || checkLabel.trim() === ""}
            onPress={() =>
              runMutation(
                () => api.workItems.addCheck(threadId, { kind: checkKind, label: checkLabel.trim(), required: true }),
                "Check added",
              )
            }
          />
        </ui.View>
      </ui.Sheet>

      {/* Waive / pass check sheet */}
      <ui.Sheet
        visible={modal?.kind === "waive_check"}
        title={modal?.kind === "waive_check" ? modal.label : "Update check"}
        onClose={() => setModal(null)}
      >
        <ui.View style={{ gap: theme.spacing.sm }}>
          <ui.TextInput
            value={draftText}
            onChangeText={setDraftText}
            placeholder="Reason or note (optional)"
            placeholderTextColor={theme.colors.textTertiary}
            style={{
              borderWidth: 1,
              borderColor: theme.colors.borderDefault,
              borderRadius: theme.radius.md,
              padding: 12,
              fontSize: 15,
              color: theme.colors.text,
            }}
          />
          <ui.View style={{ flexDirection: "row", gap: theme.spacing.sm }}>
            <ui.Button
              label="Mark passed"
              variant="primary"
              disabled={busy}
              onPress={() => {
                if (modal?.kind !== "waive_check") return;
                runMutation(
                  () =>
                    api.workItems.updateCheck(modal.targetThreadId, modal.checkId, {
                      status: "passed",
                    }),
                  "Check passed",
                );
              }}
            />
            <ui.Button
              label="Waive"
              variant="secondary"
              disabled={busy}
              onPress={() => {
                if (modal?.kind !== "waive_check") return;
                runMutation(
                  () =>
                    api.workItems.updateCheck(modal.targetThreadId, modal.checkId, {
                      status: "waived",
                      waiveReason: draftText.trim() || "Waived by owner",
                    }),
                  "Check waived",
                );
              }}
            />
          </ui.View>
        </ui.View>
      </ui.Sheet>

      {/* Assign lead or helper sheet */}
      <ui.Sheet visible={modal?.kind === "assign"} title="Assign lead or helper" onClose={() => setModal(null)}>
        <ui.View style={{ gap: theme.spacing.sm }}>
          <ui.Segmented
            options={[
              { value: "lead", label: "Lead" },
              { value: "contributor", label: "Helper" },
              { value: "reviewer", label: "Reviewer" },
            ]}
            value={assignRole}
            onChange={(next) => setAssignRole(next as AssignmentRole)}
            accessibilityLabel="Assignment role"
          />
          <ui.View style={{ flexDirection: "row", flexWrap: "wrap", gap: theme.spacing.xs }}>
            {enabledAgents.map((agent) => (
              <ui.Chip key={agent.id} label={agent.name} selected={assignAgentId === agent.id} onPress={() => setAssignAgentId(agent.id)} />
            ))}
          </ui.View>
          <ui.Button
            label="Save assignment"
            loading={busy}
            disabled={busy || assignAgentId.trim() === ""}
            onPress={() =>
              runMutation(
                () =>
                  api.workItems.upsertAssignment(threadId, {
                    principalKind: "agent",
                    agentId: assignAgentId.trim(),
                    role: assignRole,
                  }),
                "Assignment saved",
              )
            }
          />
        </ui.View>
      </ui.Sheet>

      {/* Link dependency or regression sheet */}
      <ui.Sheet visible={modal?.kind === "add_relation"} title="Link issue" onClose={() => setModal(null)}>
        <ui.View style={{ gap: theme.spacing.sm }}>
          <ui.Segmented
            options={[
              { value: "depends_on", label: "Depends on" },
              { value: "regression_of", label: "Regression of" },
            ]}
            value={relationKind}
            onChange={(next) => setRelationKind(next as "depends_on" | "regression_of")}
            accessibilityLabel="Relation kind"
          />
          <ui.TextInput
            value={relationTarget}
            onChangeText={setRelationTarget}
            placeholder="Target thread ID (e.g. 42)"
            placeholderTextColor={theme.colors.textTertiary}
            style={{
              borderWidth: 1,
              borderColor: theme.colors.borderDefault,
              borderRadius: theme.radius.md,
              padding: 12,
              fontSize: 15,
              color: theme.colors.text,
            }}
          />
          <ui.Button
            label="Add link"
            loading={busy}
            disabled={busy || !/^\d+$/.test(relationTarget.trim())}
            onPress={() =>
              runMutation(
                () =>
                  api.workItems.addRelation(threadId, {
                    kind: relationKind,
                    toThreadId: Number(relationTarget.trim()),
                  }),
                "Relation added",
              )
            }
          />
        </ui.View>
      </ui.Sheet>

      {/* Link pull request sheet */}
      <ui.Sheet visible={modal?.kind === "link_pr"} title="Link pull request" onClose={() => setModal(null)}>
        <ui.View style={{ gap: theme.spacing.sm }}>
          <ui.TextInput
            value={prUrl}
            onChangeText={setPrUrl}
            placeholder="https://github.com/org/repo/pull/123"
            placeholderTextColor={theme.colors.textTertiary}
            autoCapitalize="none"
            autoCorrect={false}
            style={{
              borderWidth: 1,
              borderColor: theme.colors.borderDefault,
              borderRadius: theme.radius.md,
              padding: 12,
              fontSize: 15,
              color: theme.colors.text,
            }}
          />
          <ui.Button
            label="Link PR"
            loading={busy}
            disabled={busy || parsePrReference(prUrl) === null}
            onPress={() => {
              const parsed = parsePrReference(prUrl);
              if (!parsed) return;
              runMutation(() => api.workItems.linkPr(threadId, parsed), "Pull request linked");
            }}
          />
        </ui.View>
      </ui.Sheet>
    </ui.Screen>
  );
}

export default IssueDetailScreen;
