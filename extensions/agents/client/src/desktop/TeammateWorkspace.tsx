import { useEffect, useMemo, useState } from "react";
import type { Agent, AgentPrincipalKind, Approver, Policy, SpaceView, TrustedRequester } from "@opensecond/api-types";
import { NewTeammatePanel } from "./NewTeammatePanel.js";
import { openOrCreateAgentDm } from "./openAgentDm.js";
import { SpaceTeammateList } from "./SpaceTeammateList.js";
import { TeammateProfilePanel, type TeammateProfileOps } from "./TeammateProfilePanel.js";
import {
  EXT_PERSONAL_MSG,
  PERSONAL_SPACE_ID,
  adjustTeammateContext,
  chiefOfStaffOf,
  groupAgentsBySpace,
  resolveAgentSpaceId,
  spaceNameOf,
  userSpaces,
} from "./spaceTeammates.js";
import { setTeammateChatContext, type TeammateChatContext } from "./teammateChatContext.js";
import { teammateIdFor } from "./teammatesModel.js";
import { apiErrorCode, useAgentsDesktopHost, type AgentsDesktopHost, type AgentsDesktopUiKit } from "./types.js";

export interface TeammateWorkspaceProps {
  initialAgentId?: string;
  initialSpaceId?: number | null;
  layout?: "split" | "embedded";
  showSpacePills?: boolean;
  adding?: boolean;
  onAddingChange?: (adding: boolean) => void;
  onSummaryChange?: (summary: string) => void;
  /** Compact single-pane navigation inside a dialog (`TeamDrawer`). */
  compact?: boolean;
  /** Optional callback after opening chat or asking the Chief of Staff (closes drawer). */
  onCloseContainer?: () => void;
  /** Optional preview fallback data when running in preview mode. */
  previewAgents?: readonly Agent[];
  previewPoliciesByAgent?: Readonly<Record<string, readonly Policy[]>>;
  previewApprovers?: readonly Approver[];
  previewRequesters?: readonly TrustedRequester[];
  host?: AgentsDesktopHost;
  ui?: Partial<AgentsDesktopUiKit>;
}

const DEFAULT_PERSONAL_SPACE: SpaceView = {
  id: 1,
  name: "Personal",
  slug: "personal",
  kind: "personal",
  personal: true,
  createdAt: "",
};

const PREVIEW_SPACES: readonly SpaceView[] = [
  DEFAULT_PERSONAL_SPACE,
  { id: 2, name: "Northwind", slug: "northwind", kind: "external", personal: false, createdAt: "" },
];

/** Shared Space-native teammates master/detail workspace powering TeammatesPage, TeamDrawer, and SettingsAgentsPane. */
export function TeammateWorkspace({
  initialAgentId,
  initialSpaceId = null,
  layout = "embedded",
  showSpacePills = layout !== "split",
  adding: controlledAdding,
  onAddingChange,
  onSummaryChange,
  compact = false,
  onCloseContainer,
  previewAgents,
  previewPoliciesByAgent,
  previewApprovers,
  previewRequesters,
  host: hostOverride,
  ui: uiOverride,
}: TeammateWorkspaceProps) {
  const host = useAgentsDesktopHost(hostOverride);
  const isPreview = Boolean(host.preview);
  const api = isPreview ? null : (host.api ?? null);
  const state = host.state ?? null;

  const spaces = useMemo(() => {
    const visible = userSpaces(host.spaces ?? []);
    if (visible.length > 0) return visible;
    return isPreview ? PREVIEW_SPACES : [DEFAULT_PERSONAL_SPACE];
  }, [host.spaces, isPreview]);

  const rooms = useMemo(() => host.rooms ?? state?.rooms ?? [], [host.rooms, state?.rooms]);
  const [agents, setAgents] = useState<Agent[]>(() => {
    if (host.agents) return host.agents.map((a) => ({ ...a }));
    if (isPreview && previewAgents) return previewAgents.map((a) => ({ ...a }));
    return (state?.agents ?? []).map((a) => ({ ...a }));
  });
  const [policiesByAgent, setPoliciesByAgent] = useState<Record<string, Policy[]>>(() => {
    const src = host.policiesByAgent ?? (isPreview ? previewPoliciesByAgent : undefined);
    if (!src) return {};
    const out: Record<string, Policy[]> = {};
    for (const [k, v] of Object.entries(src)) out[k] = [...v];
    return out;
  });
  const [approvers, setApprovers] = useState<Approver[]>(() => (isPreview && previewApprovers ? [...previewApprovers] : []));
  const [requesters, setRequesters] = useState<TrustedRequester[]>(() => (isPreview && previewRequesters ? [...previewRequesters] : []));
  const [selectedSpaceId, setSelectedSpaceId] = useState<number | null>(initialSpaceId);
  const [selectedId, setSelectedId] = useState<string | null>(initialAgentId ?? (compact ? null : (agents[0]?.id ?? "main")));
  const [innerAdding, setInnerAdding] = useState(false);
  const adding = controlledAdding ?? innerAdding;
  const setAdding = onAddingChange ?? setInnerAdding;
  const [busy, setBusy] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  useEffect(() => {
    if (!isPreview && host.refreshSpaces && (host.spaces?.length ?? 0) === 0) {
      host.refreshSpaces().catch(() => undefined);
    }
  }, [host, isPreview]);

  useEffect(() => {
    if (!api?.list) return undefined;
    let active = true;
    Promise.all([
      api.list(),
      api.listApprovers ? api.listApprovers() : Promise.resolve<Approver[]>([]),
      api.getTrustedRequesters ? api.getTrustedRequesters() : Promise.resolve({ requesters: [] as TrustedRequester[] }),
    ])
      .then(([aList, appList, trRes]) => {
        if (!active) return;
        setAgents(aList);
        setApprovers(appList);
        setRequesters(trRes.requesters);
        if (!compact && aList[0]) {
          setSelectedId((cur) => (cur && aList.some((a) => a.id === cur) ? cur : aList[0]!.id));
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [api, compact]);

  useEffect(() => {
    if (!api?.get || !selectedId) return undefined;
    const ctrl = new AbortController();
    api
      .get(selectedId, ctrl.signal)
      .then((res) => setPoliciesByAgent((prev) => ({ ...prev, [selectedId]: res.policies ?? [] })))
      .catch(() => undefined);
    return () => ctrl.abort();
  }, [api, selectedId]);

  const chief = useMemo(() => chiefOfStaffOf(state, agents), [agents, state]);
  const groups = useMemo(() => groupAgentsBySpace(agents, spaces, rooms, selectedSpaceId), [agents, rooms, selectedSpaceId, spaces]);
  const allGroups = useMemo(() => groupAgentsBySpace(agents, spaces, rooms, null), [agents, rooms, spaces]);
  const summaryLabel = `${agents.length} across ${allGroups.length} ${allGroups.length === 1 ? "space" : "spaces"}`;

  useEffect(() => {
    onSummaryChange?.(summaryLabel);
  }, [onSummaryChange, summaryLabel]);

  const selected = selectedId ? (agents.find((a) => a.id === selectedId) ?? null) : null;
  const selectedRoom = selected ? rooms.find((r) => r.id === (selected.dmRoomId ?? selected.room)) : undefined;
  const selectedSpaceIdOfAgent = selected ? resolveAgentSpaceId(selected, rooms) : PERSONAL_SPACE_ID;
  const selectedSpaceName = spaceNameOf(selectedSpaceIdOfAgent, spaces);
  const selectedIsPersonal =
    selectedSpaceIdOfAgent === PERSONAL_SPACE_ID || spaces.find((s) => s.id === selectedSpaceIdOfAgent)?.personal === true;

  const patchLocal = (id: string, fn: (a: Agent) => Agent) => setAgents((prev) => prev.map((a) => (a.id === id ? fn(a) : a)));

  const runPatch = async (agent: Agent, title: string, fn: (c: NonNullable<typeof api>) => Promise<Agent>) => {
    if (!api) {
      host.toast?.({ title, tone: "success" });
      return;
    }
    setBusy(true);
    try {
      const updated = await fn(api);
      patchLocal(agent.id, () => updated);
      await host.refreshRoomState?.();
      host.toast?.({ title, tone: "success" });
    } catch (err) {
      host.toast?.({ title: "Could not update teammate", description: err instanceof Error ? err.message : undefined, tone: "danger" });
    } finally {
      setBusy(false);
    }
  };

  const openChatRoom = (roomId: number) => {
    host.openRoom?.(roomId);
    onCloseContainer?.();
  };

  const openAgentChat = (agent: Agent) => {
    openOrCreateAgentDm(
      {
        preview: isPreview,
        openDm: api?.openDm,
        openRoom: (roomId) => host.openRoom?.(roomId),
        openThread: host.openThread,
        refreshRoomState: host.refreshRoomState,
      },
      agent,
    )
      .then((res) => {
        const dmId = res?.dmRoomId ?? null;
        if (dmId != null) {
          patchLocal(agent.id, (a) => ({ ...a, dmRoomId: dmId, room: dmId }));
        }
        onCloseContainer?.();
      })
      .catch((err) => {
        host.toast?.({
          title: `Could not open chat with ${agent.name}`,
          description: err instanceof Error ? err.message : undefined,
          tone: "danger",
        });
      });
  };

  const askChief = (prompt: string, context?: TeammateChatContext) => {
    if (context) setTeammateChatContext(chief.room, context);
    host.setDraft?.(chief.room, prompt);
    host.openRoom?.(chief.room);
    onCloseContainer?.();
  };

  const createManual = async (input: {
    name: string;
    homeSpace: number;
    principalKind: AgentPrincipalKind;
    policyId?: string;
    persona: string | null;
  }) => {
    setCreateError(null);
    const id = teammateIdFor(input.name);
    if (!id) return;
    if (!api?.create) {
      const created: Agent = { ...input, id, principal: `agent:${id}`, room: 1, enabled: true, pendingApprovals: 0 };
      setAgents((prev) => [...prev, created]);
      setSelectedId(id);
      setAdding(false);
      return;
    }
    setBusy(true);
    try {
      const { policyId, ...rest } = input;
      const res = await api.create({
        ...rest,
        id,
        principal: `agent:${id}`,
        ...(policyId ? { brain: { policyId } } : {}),
        enabled: true,
      });
      setAgents((prev) => [...prev, res.agent]);
      setSelectedId(res.agent.id);
      setAdding(false);
      await host.refreshRoomState?.();
      host.toast?.({ title: `${res.agent.name} is on your team`, tone: "success" });
    } catch (err) {
      const code = apiErrorCode(err);
      setCreateError(
        code === "external_principal_personal_space_forbidden"
          ? EXT_PERSONAL_MSG
          : code === "space_compute_denied"
            ? "The selected compute policy is not granted to that Space."
            : err instanceof Error
              ? err.message
              : "Could not create teammate",
      );
    } finally {
      setBusy(false);
    }
  };

  const split = layout === "split";
  const ops: TeammateProfileOps | null = selected
    ? {
        toggle: (enabled) => {
          patchLocal(selected.id, (a) => ({ ...a, enabled }));
          runPatch(selected, enabled ? `${selected.name} is active` : `${selected.name} paused`, (c) =>
            c.update ? c.update(selected.id, { enabled }).then((r) => r.agent) : Promise.resolve({ ...selected, enabled }),
          ).catch(() => undefined);
        },
        msg: () => {
          openAgentChat(selected);
        },
        adjust: (prompt) => askChief(prompt, adjustTeammateContext(selected, selectedSpaceName)),
        history: () => {
          onCloseContainer?.();
          host.openApprovals?.(selected.id);
        },
        limit: (budgetLimitCents) => {
          runPatch(selected, `Updated limit for ${selected.name}`, (c) =>
            c.updateSupervision
              ? c.updateSupervision(selected.id, { budgetLimitCents }).then((r) => r.agent)
              : Promise.resolve({ ...selected, budgetLimitCents }),
          ).catch(() => undefined);
        },
        policy: (kind, approver) => {
          const cur = policiesByAgent[selected.id] ?? [];
          const next: Policy[] = [...cur.filter((p) => p.kind !== kind), { kind, approver, approvers: [approver] }];
          setPoliciesByAgent((prev) => ({ ...prev, [selected.id]: next }));
          if (!api?.replacePolicies) return;
          api
            .replacePolicies(selected.id, { policies: next })
            .then((r) => setPoliciesByAgent((prev) => ({ ...prev, [selected.id]: r.policies ?? [] })))
            .catch((err) => {
              setPoliciesByAgent((prev) => ({ ...prev, [selected.id]: cur }));
              host.toast?.({
                title: "Could not save rule",
                description: err instanceof Error ? err.message : undefined,
                tone: "danger",
              });
            });
        },
        persona: (persona) => {
          runPatch(selected, `Updated ${selected.name}`, (c) =>
            c.update ? c.update(selected.id, { persona }).then((r) => r.agent) : Promise.resolve({ ...selected, persona }),
          ).catch(() => undefined);
        },
        kind: (principalKind) => {
          if ((selected.homeSpace ?? 1) === 1 && principalKind === "external_principal") {
            host.toast?.({ title: "Blocked in Personal Space", description: EXT_PERSONAL_MSG, tone: "danger" });
            return;
          }
          runPatch(selected, `Updated ${selected.name}`, (c) =>
            c.update ? c.update(selected.id, { principalKind }).then((r) => r.agent) : Promise.resolve({ ...selected, principalKind }),
          ).catch(() => undefined);
        },
        sup: (change) => {
          runPatch(selected, `Updated ${selected.name}`, (c) =>
            c.updateSupervision
              ? c.updateSupervision(selected.id, change).then((r) => r.agent)
              : Promise.resolve({ ...selected, ...change }),
          ).catch(() => undefined);
        },
        supAct: (action) => {
          runPatch(selected, `${selected.name}: ${action}`, (c) =>
            c.supervisionAction ? c.supervisionAction(selected.id, { action }).then((r) => r.agent.agent) : Promise.resolve(selected),
          ).catch(() => undefined);
        },
        addApp: (name, webhookUrl) => {
          const id = teammateIdFor(name);
          if (!id) return;
          const p: Approver = { id, name, webhookUrl: webhookUrl || null, link: true };
          if (!api?.createApprover) setApprovers((x) => [...x, p]);
          else
            api.createApprover(p).then(
              (r) => setApprovers((x) => [...x, r]),
              () => undefined,
            );
        },
        rmApp: (id) => {
          if (!api?.deleteApprover) setApprovers((x) => x.filter((a) => a.id !== id));
          else api.deleteApprover(id).then(setApprovers, () => undefined);
        },
        addReq: (label) => {
          const next: TrustedRequester[] = [...requesters, { requester: label, agent: selected.id, channel_kind: "app" }];
          setRequesters(next);
          api?.replaceTrustedRequesters?.({ requesters: next }).then(
            (r) => setRequesters(r.requesters),
            () => undefined,
          );
        },
        rmReq: (idx) => {
          const next = requesters.filter((_, i) => i !== idx);
          setRequesters(next);
          api?.replaceTrustedRequesters?.({ requesters: next }).catch(() => undefined);
        },
        brain: (brain) => patchLocal(selected.id, (a) => ({ ...a, brain })),
        del: () => {
          const prev = agents;
          const rest = agents.filter((a) => a.id !== selected.id);
          setAgents(rest);
          setSelectedId(compact ? null : (rest[0]?.id ?? null));
          if (!api?.delete) {
            host.toast?.({ title: `Removed ${selected.name}`, tone: "info" });
            return;
          }
          api
            .delete(selected.id)
            .then(async (res) => {
              setAgents(res.agents);
              await host.refreshRoomState?.();
              host.toast?.({ title: `Removed ${selected.name}`, tone: "info" });
            })
            .catch((err) => {
              setAgents(prev);
              setSelectedId(selected.id);
              host.toast?.({
                title: "Could not delete teammate",
                description: err instanceof Error ? err.message : undefined,
                tone: "danger",
              });
            });
        },
      }
    : null;

  const listNode = (
    <SpaceTeammateList
      groups={groups}
      spaces={spaces}
      rooms={rooms}
      selectedSpaceId={selectedSpaceId}
      selectedAgentId={adding ? null : (selected?.id ?? null)}
      chief={chief}
      layout={layout}
      showSpacePills={showSpacePills}
      onSelectSpace={setSelectedSpaceId}
      onSelectAgent={(id) => {
        setAdding(false);
        setSelectedId(id);
      }}
      onOpenChat={openChatRoom}
      onOpenAgentChat={openAgentChat}
      onNewTeammate={() => {
        setCreateError(null);
        setAdding(true);
      }}
      onAskChiefNew={split ? askChief : undefined}
      ui={uiOverride}
    />
  );

  const detailNode = adding ? (
    <div className={split ? "w-full max-w-[480px]" : undefined}>
      <NewTeammatePanel
        chief={chief}
        spaces={spaces}
        defaultSpaceId={selectedSpaceId ?? host.activeSpaceId ?? PERSONAL_SPACE_ID}
        policies={host.computePolicies ?? []}
        busy={busy}
        error={createError}
        onAskChief={(prompt) =>
          askChief(prompt, {
            kind: "create",
            spaceName: spaceNameOf(selectedSpaceId ?? host.activeSpaceId ?? PERSONAL_SPACE_ID, spaces),
          })
        }
        onCreateManual={(input) => {
          createManual(input).catch(() => undefined);
        }}
        onImport={() => {
          onCloseContainer?.();
          host.openTeammateImport?.();
        }}
        onClose={() => setAdding(false)}
        ui={uiOverride}
      />
    </div>
  ) : selected && ops ? (
    <TeammateProfilePanel
      key={selected.id}
      agent={selected}
      allAgents={agents}
      room={selectedRoom}
      spaceName={selectedSpaceName}
      isPersonalSpace={selectedIsPersonal}
      bare={split}
      chief={chief}
      policies={policiesByAgent[selected.id] ?? []}
      approvers={approvers}
      requesters={requesters}
      spaces={spaces}
      busy={busy}
      ops={ops}
      host={hostOverride}
      ui={uiOverride}
    />
  ) : null;

  if (compact) {
    if (adding || selected) {
      return (
        <div className="tm-w flex flex-col gap-3">
          {!adding && selected && (
            <button
              type="button"
              className="wk-xs wk-mt self-start font-medium hover:text-[var(--eh-text)]"
              onClick={() => setSelectedId(null)}
            >
              ← All teammates
            </button>
          )}
          {detailNode}
        </div>
      );
    }
    return <div className="tm-w">{listNode}</div>;
  }

  if (split) {
    return (
      <div className="tm-w tm-split">
        {listNode}
        <div className="tm-right">{detailNode}</div>
      </div>
    );
  }

  return (
    <div className="tm-w tm-grid">
      <div className="min-w-0">{listNode}</div>
      <div className="min-w-0">{detailNode}</div>
    </div>
  );
}
