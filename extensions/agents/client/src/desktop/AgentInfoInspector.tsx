import { useCallback, useEffect, useMemo, useState } from "react";
import type { AgentGroupMembership, AgentInfoResponse, AgentInfoUpdateRequest, AvailableGroupSummary } from "@opensecond/api-types";
import { castRoleFor } from "./cast.js";
import {
  CANONICAL_MODE_OPTIONS,
  ESCALATION_POLICY_OPTIONS,
  LIMIT_PRESETS,
  NOTIFICATION_MODE_OPTIONS,
  availabilityDotColor,
  availabilityLabel,
  brakeLabel,
  buildPreviewAgentInfo,
  formatMonthlyLimitSummary,
  formatUsdFromCents,
  modeBadgeLabel,
} from "./groupInfoModel.js";
import { CastTile } from "./TeammateAvatar.js";
import { cn, useAgentsDesktopHost, useAgentsDesktopUiKit, type AgentsDesktopHost, type AgentsDesktopUiKit } from "./types.js";

const CARD = "overflow-hidden rounded-[var(--eh-radius-lg)] border border-[var(--eh-border-subtle)] bg-[var(--eh-card-bg)]";
const ROW = "flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-list";
const ROW_HOVER = `${ROW} hover:bg-[var(--eh-hover)]`;
const SUB_PANEL = "flex flex-col gap-2 border-t border-[var(--eh-border-subtle)] bg-[var(--eh-surface-raised)] px-3.5 py-2.5";
const BADGE_BASE = "shrink-0 rounded-full border px-1.5 py-0.5 text-micro font-semibold";
const GUEST_CLS = `${BADGE_BASE} border-[var(--eh-guest-border)] bg-[var(--eh-guest-bg)] text-[var(--eh-guest-ink)]`;
const LEAD_CLS = `${BADGE_BASE} border-[var(--eh-lead-border)] bg-[var(--eh-lead-bg)] text-[var(--eh-lead-ink)]`;
const MODE_CLS = `${BADGE_BASE} border-[var(--eh-border-subtle)] bg-[var(--eh-surface-raised)] text-[var(--eh-text-muted)]`;

function GuestBadge() {
  return <span className={GUEST_CLS}>Guest</span>;
}

function LeadBadge() {
  return <span className={LEAD_CLS}>Lead</span>;
}

function ModeBadge({ mode }: { mode: AgentGroupMembership["mode"] }) {
  return <span className={MODE_CLS}>{modeBadgeLabel(mode)}</span>;
}

export interface AgentInfoInspectorProps {
  roomId: number;
  agentId: string;
  canReturnToGroup?: boolean;
  onBackToGroup?: () => void;
  onClose?: () => void;
  host?: AgentsDesktopHost;
  ui?: Partial<AgentsDesktopUiKit>;
}

/** W13.8L/D Desktop Agent Info Inspector. */
export function AgentInfoInspector({
  roomId,
  agentId,
  canReturnToGroup = false,
  onBackToGroup,
  onClose,
  host: hostOverride,
  ui: uiOverride,
}: AgentInfoInspectorProps) {
  const host = useAgentsDesktopHost(hostOverride);
  const { Button, Icon, IconButton, Input, ProgressBar, SegmentedControl, Switch, Textarea } = useAgentsDesktopUiKit(uiOverride);
  const api = host.api ?? null;
  const state = host.state ?? null;
  const spaces = host.spaces ?? [];
  const handleClose = useCallback(() => {
    if (onClose) onClose();
    else host.closeRoomSidebar?.();
  }, [host, onClose]);

  const [info, setInfo] = useState<AgentInfoResponse | null>(null);
  const [saving, setSaving] = useState(false);
  const [editingRole, setEditingRole] = useState(false);
  const [roleDraft, setRoleDraft] = useState("");
  const [instrDraft, setInstrDraft] = useState("");
  const [expanded, setExpanded] = useState<"none" | "apps" | "approvals" | "model" | "limit">("none");
  const [addGroupOpen, setAddGroupOpen] = useState(false);
  const [customLimit, setCustomLimit] = useState("");
  const [driverDraft, setDriverDraft] = useState("");
  const [modelDraft, setModelDraft] = useState("");

  const isLive = !host.preview && Boolean(api?.getInfo);
  const previewInfo = useMemo(() => buildPreviewAgentInfo(agentId, state, spaces), [agentId, spaces, state]);

  const loadInfo = useCallback(
    async (signal?: AbortSignal) => {
      if (!isLive || !api?.getInfo) return;
      try {
        const res = await api.getInfo(agentId, signal);
        if (!signal?.aborted) setInfo(res);
      } catch {
        // Older server or aborted
      }
    },
    [agentId, api, isLive],
  );

  useEffect(() => {
    setInfo(null);
    setEditingRole(false);
    setAddGroupOpen(false);
    setExpanded("none");
    if (!isLive) return undefined;
    const ctrl = new AbortController();
    loadInfo(ctrl.signal).catch(() => undefined);
    return () => ctrl.abort();
  }, [isLive, loadInfo]);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
      handleClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleClose]);

  const data = info ?? previewInfo;
  const isMain = data.id === "main";
  const groups = data.groupsInCommon ?? [];
  const available = data.availableGroups ?? [];
  const appItems = data.appsTools.items ?? [];

  const patchInfo = async (patch: AgentInfoUpdateRequest) => {
    if (!isLive || !api?.updateInfo || saving) return;
    setSaving(true);
    try {
      setInfo(await api.updateInfo(agentId, patch));
      if (host.refreshRoomState) {
        host.refreshRoomState(roomId).catch(() => undefined);
      }
    } catch (err) {
      host.toast?.({
        tone: "danger",
        title: `Could not update ${data.name}`,
        description: err instanceof Error ? err.message : "Failed",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleGroupMode = async (group: AgentGroupMembership, mode: AgentGroupMembership["mode"]) => {
    if (!isLive || !host.updateGroupMember || mode === group.mode) return;
    try {
      await host.updateGroupMember(group.room, agentId, { mode });
      await loadInfo();
    } catch (err) {
      host.toast?.({
        tone: "danger",
        title: "Could not change mode",
        description: err instanceof Error ? err.message : "Failed",
      });
    }
  };

  const handleAddToGroup = async (group: AvailableGroupSummary) => {
    if (!isLive || !api?.addToGroup) return;
    try {
      setInfo(
        await api.addToGroup(agentId, {
          room: group.room,
          mode: "listen",
          sharePastMessages: group.wouldJoinAsGuest ? false : group.defaultSharePastMessages,
        }),
      );
      setAddGroupOpen(false);
    } catch (err) {
      host.toast?.({
        tone: "danger",
        title: `Could not add to ${group.name}`,
        description: err instanceof Error ? err.message : "Failed",
      });
    }
  };

  const saveRole = async () => {
    const patch: AgentInfoUpdateRequest = {};
    const nextRole = roleDraft.trim() || null;
    if (nextRole !== (data.role ?? null)) patch.role = nextRole;
    if (!isMain && (instrDraft.trim() || null) !== (data.instructions ?? null)) patch.instructions = instrDraft.trim() || null;
    if (Object.keys(patch).length > 0) await patchInfo(patch);
    setEditingRole(false);
  };

  const toggle = (k: typeof expanded) => setExpanded((c) => (c === k ? "none" : k));
  const sepRow = cn(ROW_HOVER, "border-t border-[var(--eh-border-subtle)]");

  return (
    <div data-testid="agent-info-inspector" className="flex min-h-0 flex-1 flex-col overflow-y-auto px-5 pb-6">
      <header className="flex h-[56px] shrink-0 items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          {canReturnToGroup && onBackToGroup && (
            <IconButton
              size="sm"
              variant="ghost"
              aria-label="Back to group info"
              icon={<Icon name="arrow-left" className="h-4 w-4" />}
              onClick={onBackToGroup}
            />
          )}
          <h2 className="truncate text-header font-semibold text-[var(--eh-text)]">Agent info</h2>
        </div>
        <IconButton
          size="sm"
          variant="ghost"
          aria-label="Close agent info"
          icon={<Icon name="x" className="h-4 w-4" />}
          onClick={handleClose}
        />
      </header>

      <div className="flex flex-col items-center gap-2 pt-2 pb-4 text-center">
        <span
          data-testid="desktop-agent-availability"
          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--eh-border-subtle)] bg-[var(--eh-surface-raised)] px-2.5 py-0.5 text-caption font-medium text-[var(--eh-text-muted)]"
        >
          <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: availabilityDotColor(data.availabilityStatus) }} />
          {availabilityLabel(data.availabilityStatus)}
        </span>
        <CastTile
          role={castRoleFor({ id: data.id, name: data.name })}
          size={60}
          radius={18}
          state={!data.active ? "resting" : data.availabilityStatus === "busy" ? "working" : "idle"}
        />
        <h3 className="text-page-title font-bold tracking-[-0.02em] text-[var(--eh-text)]">{data.name}</h3>
        <div className="text-list text-[var(--eh-text-muted)]">
          {[data.role, `${data.homeSpaceName} space`].filter(Boolean).join(" · ")}
        </div>
      </div>

      <div data-testid="desktop-agent-quick-actions" className="mb-4 grid grid-cols-3 gap-2">
        {(
          [
            ["voice", "Voice", "mic", () => data.dmRoomId != null && host.openRoom?.(data.dmRoomId)],
            ["threads", "Threads", "message", () => host.openRoomSidebarTab?.(roomId, "threads")],
            ["search", "Search", "search", () => host.openRoomSidebarTab?.(roomId, "threads")],
          ] as const
        ).map(([id, label, icon, onClick]) => (
          <button
            key={id}
            type="button"
            data-testid={`desktop-agent-action-${id}`}
            onClick={onClick}
            className="flex flex-col items-center gap-1 rounded-[var(--eh-radius-lg)] border border-[var(--eh-border-subtle)] bg-[var(--eh-surface-raised)] px-2 py-2.5 text-caption font-medium text-[var(--eh-text-muted)] hover:text-[var(--eh-text)]"
          >
            <Icon name={icon} className="h-4 w-4" aria-hidden="true" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      <div data-testid="desktop-agent-counts" className={cn(CARD, "mb-4")}>
        {(
          [
            ["Threads & tasks", String(data.counts.threads), "git-branch"],
            ["Media, files and links", String(data.counts.media), "file-text"],
            ["Memory", `${data.counts.memory} notes`, "layers"],
            ["Starred", String(data.counts.starred), "star"],
          ] as const
        ).map(([label, value, icon], idx) => (
          <div key={label} className={cn(ROW, idx > 0 && "border-t border-[var(--eh-border-subtle)]")}>
            <Icon name={icon} className="h-4 w-4 text-[var(--eh-text-faint)]" aria-hidden="true" />
            <span className="flex-1 text-[var(--eh-text)]">{label}</span>
            <span className="text-[var(--eh-text-muted)] tabular-nums">{value}</span>
          </div>
        ))}
      </div>

      <div className={cn(CARD, "mb-4")}>
        {editingRole ? (
          <div className="flex flex-col gap-2 p-3">
            <Input
              data-testid="desktop-agent-role-input"
              value={roleDraft}
              onChange={(e) => setRoleDraft(e.target.value)}
              placeholder="Role subtitle"
              aria-label="Role subtitle"
            />
            {!isMain && (
              <Textarea
                data-testid="desktop-agent-instructions-input"
                value={instrDraft}
                onChange={(e) => setInstrDraft(e.target.value)}
                rows={3}
                placeholder="Instructions…"
                aria-label="Instructions"
              />
            )}
            <div className="flex justify-end gap-1.5">
              <Button size="sm" variant="ghost" onClick={() => setEditingRole(false)}>
                Cancel
              </Button>
              <Button
                size="sm"
                variant="primary"
                disabled={saving}
                onClick={() => {
                  saveRole().catch(() => undefined);
                }}
              >
                Save
              </Button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            data-testid="desktop-agent-role-row"
            onClick={() => {
              setRoleDraft(data.role ?? "");
              setInstrDraft(data.instructions ?? "");
              setEditingRole(true);
            }}
            className={ROW_HOVER}
          >
            <Icon name="user" className="h-4 w-4 text-[var(--eh-text-faint)]" aria-hidden="true" />
            <span className="flex-1 text-[var(--eh-text)]">Role &amp; instructions</span>
            <span className="max-w-[140px] truncate text-caption text-[var(--eh-text-muted)]">{data.role || "Edit"}</span>
          </button>
        )}

        <button type="button" onClick={() => toggle("apps")} className={sepRow}>
          <Icon name="layout-grid" className="h-4 w-4 text-[var(--eh-text-faint)]" aria-hidden="true" />
          <span className="flex-1 text-[var(--eh-text)]">Apps &amp; tools</span>
          <span className="text-caption text-[var(--eh-text-muted)]">{data.appsTools.count} apps</span>
        </button>
        {expanded === "apps" && (
          <div className={SUB_PANEL}>
            {appItems.length === 0 ? (
              <span className="text-caption text-[var(--eh-text-faint)]">No connected apps or tools.</span>
            ) : (
              appItems.map((item) => (
                <div key={`${item.kind}:${item.name}`} className="flex items-center gap-2 text-caption">
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: item.connected ? "var(--eh-avail-active)" : "var(--eh-avail-offline)" }}
                  />
                  <span className="flex-1 truncate font-medium text-[var(--eh-text)]">{item.name}</span>
                  <span className="text-[var(--eh-text-faint)]">{item.kind}</span>
                </div>
              ))
            )}
          </div>
        )}

        <button type="button" onClick={() => toggle("approvals")} className={sepRow}>
          <Icon name="shield-check" className="h-4 w-4 text-[var(--eh-text-faint)]" aria-hidden="true" />
          <span className="flex-1 text-[var(--eh-text)]">Approvals &amp; limits</span>
          <span className="text-caption text-[var(--eh-text-muted)]">{data.approvalsLimits.summary}</span>
        </button>
        {expanded === "approvals" && (
          <div className={SUB_PANEL}>
            <SegmentedControl
              aria-label="Escalation policy"
              size="sm"
              value={data.approvalsLimits.escalationPolicy}
              onChange={(v) => {
                patchInfo({ escalationPolicy: v }).catch(() => undefined);
              }}
              options={ESCALATION_POLICY_OPTIONS}
            />
            <div className="flex items-center justify-between gap-2 text-caption text-[var(--eh-text-muted)]">
              <span>Allow worker shell</span>
              <Switch
                checked={data.approvalsLimits.workerShell}
                disabled={saving}
                aria-label="Allow worker shell commands"
                onCheckedChange={(workerShell) => {
                  patchInfo({ workerShell }).catch(() => undefined);
                }}
              />
            </div>
          </div>
        )}

        <div className="flex flex-col gap-1.5 border-t border-[var(--eh-border-subtle)] px-3.5 py-2.5">
          <div className="flex items-center gap-2.5 text-list">
            <Icon name="bell" className="h-4 w-4 text-[var(--eh-text-faint)]" aria-hidden="true" />
            <span className="flex-1 text-[var(--eh-text)]">Notifications</span>
          </div>
          <SegmentedControl
            aria-label="Agent notifications"
            size="sm"
            value={data.notifications}
            onChange={(v) => {
              patchInfo({ notifications: v }).catch(() => undefined);
            }}
            options={NOTIFICATION_MODE_OPTIONS}
          />
        </div>

        <button
          type="button"
          onClick={() => {
            setDriverDraft(data.modelCompute.brain?.primary?.driver ?? "");
            setModelDraft(data.modelCompute.brain?.primary?.model ?? "");
            toggle("model");
          }}
          className={sepRow}
        >
          <Icon name="cpu" className="h-4 w-4 text-[var(--eh-text-faint)]" aria-hidden="true" />
          <span className="flex-1 text-[var(--eh-text)]">Model &amp; compute</span>
          <span className="max-w-[120px] truncate text-caption text-[var(--eh-text-muted)]">{data.modelCompute.label}</span>
        </button>
        {expanded === "model" && (
          <div className={SUB_PANEL}>
            <Input
              value={driverDraft}
              onChange={(e) => setDriverDraft(e.target.value)}
              placeholder={data.modelCompute.defaultProvider ?? "Driver"}
              aria-label="Provider override"
            />
            <Input
              value={modelDraft}
              onChange={(e) => setModelDraft(e.target.value)}
              placeholder={data.modelCompute.defaultModel ?? "Model"}
              aria-label="Model override"
            />
            <div className="flex justify-end gap-1.5">
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  patchInfo({ modelCompute: { primary: null, work: null } }).catch(() => undefined);
                  setExpanded("none");
                }}
              >
                Auto
              </Button>
              <Button
                size="sm"
                variant="primary"
                onClick={() => {
                  const existing = data.modelCompute.brain?.primary;
                  const drv = driverDraft.trim();
                  const m = modelDraft.trim();
                  const driver = (drv || existing?.driver || "claude") as NonNullable<typeof existing>["driver"];
                  patchInfo({
                    modelCompute: {
                      primary:
                        drv || m
                          ? {
                              continuationFamily: existing?.continuationFamily ?? driver,
                              device: existing?.device ?? "server",
                              driver,
                              instanceId: existing?.instanceId ?? "default",
                              model: m || existing?.model || "",
                            }
                          : null,
                    },
                  }).catch(() => undefined);
                  setExpanded("none");
                }}
              >
                Save
              </Button>
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={() => {
            setCustomLimit(data.monthlyLimit.limitCents != null ? String(data.monthlyLimit.limitCents / 100) : "");
            toggle("limit");
          }}
          className={sepRow}
        >
          <Icon name="credit-card" className="h-4 w-4 text-[var(--eh-text-faint)]" aria-hidden="true" />
          <span className="flex-1 text-[var(--eh-text)]">Monthly limit</span>
          <span className="text-caption text-[var(--eh-text-muted)] tabular-nums">{formatMonthlyLimitSummary(data.monthlyLimit)}</span>
        </button>
        {expanded === "limit" && (
          <div className={SUB_PANEL}>
            {data.monthlyLimit.utilizationPct != null && <ProgressBar value={Math.min(100, data.monthlyLimit.utilizationPct)} />}
            <div className="flex flex-wrap gap-1.5">
              {LIMIT_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => {
                    patchInfo({ monthlyLimitCents: p.cents }).catch(() => undefined);
                  }}
                  className={cn(
                    "rounded-full border px-2.5 py-0.5 text-micro font-semibold",
                    data.monthlyLimit.limitCents === p.cents
                      ? "border-[var(--eh-text)] bg-[var(--eh-text)] text-[var(--eh-cta-fg)]"
                      : "border-[var(--eh-border)] bg-[var(--eh-card-bg)] text-[var(--eh-text-muted)]",
                  )}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <Input
                value={customLimit}
                onChange={(e) => setCustomLimit(e.target.value)}
                placeholder="Custom USD"
                aria-label="Custom monthly limit USD"
              />
              <Button
                size="sm"
                variant="primary"
                onClick={() => {
                  const n = Number(customLimit.trim());
                  if (!customLimit.trim()) patchInfo({ monthlyLimitCents: null }).catch(() => undefined);
                  else if (Number.isFinite(n) && n >= 0) patchInfo({ monthlyLimitCents: Math.round(n * 100) }).catch(() => undefined);
                }}
              >
                Set
              </Button>
            </div>
            <div className="text-micro text-[var(--eh-text-faint)]">
              {brakeLabel(data.monthlyLimit.brake)} · Spent {formatUsdFromCents(data.monthlyLimit.spentCents)}
            </div>
          </div>
        )}

        <div className={cn(ROW, "justify-between border-t border-[var(--eh-border-subtle)]")}>
          <span className="flex items-center gap-2.5 text-[var(--eh-text)]">
            <Icon name="check-circle" className="h-4 w-4 text-[var(--eh-text-faint)]" aria-hidden="true" />
            Active
          </span>
          <Switch
            data-testid="desktop-agent-active-switch"
            checked={data.active}
            disabled={saving || isMain}
            aria-label={`${data.name} active`}
            onCheckedChange={(active) => {
              patchInfo({ active }).catch(() => undefined);
            }}
          />
        </div>
      </div>

      <section data-testid="desktop-agent-groups" className="flex flex-col gap-2">
        <div className="flex items-center justify-between px-0.5">
          <span className="text-list font-semibold text-[var(--eh-text)]">Groups in common · {groups.length}</span>
          <Button size="sm" variant="secondary" data-testid="desktop-agent-add-group-btn" onClick={() => setAddGroupOpen((o) => !o)}>
            <Icon name="plus" className="h-3.5 w-3.5" aria-hidden="true" />
            Add to group
          </Button>
        </div>

        {addGroupOpen && (
          <div
            data-testid="desktop-agent-add-group-popover"
            className="flex flex-col gap-1 rounded-[var(--eh-radius-lg)] border border-[var(--eh-border)] bg-[var(--eh-surface-popover)] p-2 shadow-[var(--eh-shadow-md)]"
          >
            {available.length === 0 ? (
              <div className="px-2 py-2 text-caption text-[var(--eh-text-faint)]">Already in every group.</div>
            ) : (
              available.map((g) => (
                <button
                  key={g.room}
                  type="button"
                  data-testid={`desktop-agent-add-group-opt-${g.room}`}
                  onClick={() => {
                    handleAddToGroup(g).catch(() => undefined);
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-[var(--eh-radius-row)] px-2.5 py-2 text-left hover:bg-[var(--eh-hover)]"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-list font-medium text-[var(--eh-text)]">{g.name}</span>
                      {g.wouldJoinAsGuest && <GuestBadge />}
                    </div>
                    <div className="truncate text-caption text-[var(--eh-text-faint)]">
                      {g.wouldJoinAsGuest ? `${g.spaceName} · Guest — isolated to this group` : `${g.spaceName} · ${g.memberCount} members`}
                    </div>
                  </div>
                  <span className="shrink-0 text-caption font-semibold text-[var(--eh-text)]">+ Add</span>
                </button>
              ))
            )}
          </div>
        )}

        <div className={CARD}>
          {groups.length === 0 ? (
            <div className="px-3.5 py-3 text-caption text-[var(--eh-text-faint)]">No shared groups yet.</div>
          ) : (
            groups.map((g, idx) => (
              <div
                key={g.room}
                data-testid={`desktop-agent-group-${g.room}`}
                className={cn("flex flex-col gap-2 px-3.5 py-2.5", idx > 0 && "border-t border-[var(--eh-border-subtle)]")}
              >
                <button
                  type="button"
                  onClick={() => host.openRoom?.(g.room)}
                  className="flex w-full items-center justify-between gap-2 text-left"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-list font-medium text-[var(--eh-text)]">{g.name}</span>
                      {g.isGuest && <GuestBadge />}
                      {g.isLead && <LeadBadge />}
                    </div>
                    <div className="truncate text-caption text-[var(--eh-text-faint)]">
                      {g.spaceName} · {g.memberCount} members
                    </div>
                  </div>
                  <ModeBadge mode={g.mode} />
                </button>
                <SegmentedControl
                  aria-label={`${data.name} mode in ${g.name}`}
                  size="sm"
                  value={g.mode}
                  onChange={(mode) => {
                    handleGroupMode(g, mode).catch(() => undefined);
                  }}
                  options={CANONICAL_MODE_OPTIONS}
                />
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
