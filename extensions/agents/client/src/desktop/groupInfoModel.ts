import type {
  AgentAvailabilityStatus,
  AgentEscalationPolicy,
  AgentGroupMembership,
  AgentInfoResponse,
  AgentMode,
  AgentMonthlyLimitSummary,
  AvailableGroupSummary,
  BudgetBrakeStatus,
  NotificationMode,
  OpenSecondState,
  SpaceView,
} from "@opensecond/api-types";

/** Canonical UI badge label for turn-taking mode (`active`, `listen` -> Smart, `mention` -> @only). */
export function modeBadgeLabel(mode: AgentMode | null | undefined): string {
  switch (mode) {
    case "active":
      return "Active";
    case "mention":
      return "@only";
    case "listen":
    default:
      return "Smart";
  }
}

export function modeDescription(mode: AgentMode): string {
  switch (mode) {
    case "active":
      return "Answers every message in this group.";
    case "listen":
      return "Listens quietly, jumps in when relevant or @mentioned.";
    case "mention":
      return "Answers only when @mentioned.";
  }
}

export function availabilityLabel(status: AgentAvailabilityStatus | null | undefined): string {
  switch (status) {
    case "busy":
      return "Busy";
    case "idle":
      return "Idle";
    case "offline":
      return "Offline";
    case "active":
    default:
      return "Available";
  }
}

export function availabilityDotColor(status: AgentAvailabilityStatus | null | undefined): string {
  switch (status) {
    case "busy":
      return "var(--eh-avail-busy)";
    case "idle":
      return "var(--eh-avail-idle)";
    case "offline":
      return "var(--eh-avail-offline)";
    case "active":
    default:
      return "var(--eh-avail-active)";
  }
}

export const CANONICAL_MODE_OPTIONS: readonly { value: AgentMode; label: string }[] = [
  { value: "active", label: "Active" },
  { value: "listen", label: "Smart" },
  { value: "mention", label: "@only" },
];

export const NOTIFICATION_MODE_OPTIONS: readonly { value: NotificationMode; label: string }[] = [
  { value: "all", label: "All" },
  { value: "important", label: "Important" },
  { value: "muted", label: "Muted" },
];

export const ESCALATION_POLICY_OPTIONS: readonly { value: AgentEscalationPolicy; label: string }[] = [
  { value: "one_hop", label: "One hop" },
  { value: "direct_owner", label: "Direct to you" },
  { value: "manager_only", label: "Manager only" },
];

export const LIMIT_PRESETS: readonly { label: string; cents: number | null }[] = [
  { label: "No cap", cents: null },
  { label: "$10", cents: 1_000 },
  { label: "$25", cents: 2_500 },
  { label: "$50", cents: 5_000 },
  { label: "$100", cents: 10_000 },
];

export function formatUsdFromCents(cents: number): string {
  const dollars = cents / 100;
  return Number.isInteger(dollars) ? `$${dollars}` : `$${dollars.toFixed(2)}`;
}

export function formatMonthlyLimitSummary(limit: AgentMonthlyLimitSummary): string {
  const spent = formatUsdFromCents(limit.spentCents);
  if (limit.limitCents == null) return limit.spentCents > 0 ? `${spent} · No cap` : "No cap";
  return `${spent} / ${formatUsdFromCents(limit.limitCents)}`;
}

export function brakeLabel(brake: BudgetBrakeStatus): string {
  switch (brake) {
    case "hard_brake":
      return "Limit reached";
    case "soft_warn":
      return "Near limit";
    case "ok":
    default:
      return "On track";
  }
}

const spaceNameFor = (spaces: readonly SpaceView[], id: number, fallback = "Personal") => spaces.find((s) => s.id === id)?.name ?? fallback;

/** Builds a preview fallback `AgentInfoResponse` from workspace state when offline or in preview mode. */
export function buildPreviewAgentInfo(
  agentId: string,
  state: Pick<OpenSecondState, "agents" | "rooms"> | null | undefined,
  spaces: readonly SpaceView[],
): AgentInfoResponse {
  const row = state?.agents?.find((a) => a.id === agentId);
  const homeSpaceId = row?.homeSpace ?? 1;
  const homeSpaceName = spaceNameFor(spaces, homeSpaceId);
  const rooms = state?.rooms ?? [];
  const groupsInCommon: AgentGroupMembership[] = rooms
    .filter((r) => r.kind === "ongoing" && (r.agents ?? []).some((m) => m.agent === agentId))
    .map((r) => {
      const m = (r.agents ?? []).find((x) => x.agent === agentId)!;
      const sid = r.space ?? 1;
      return {
        room: r.id,
        name: r.name,
        spaceId: sid,
        spaceName: spaceNameFor(spaces, sid, homeSpaceName),
        isGuest: sid !== homeSpaceId,
        isLead: agentId === "main",
        joinedAt: "",
        memberCount: 1 + (r.agents?.length ?? 0),
        mode: m.mode === "active" || m.mode === "mention" ? m.mode : "listen",
        sharePastMessages: sid === homeSpaceId,
      };
    });
  const inIds = new Set(groupsInCommon.map((g) => g.room));
  const availableGroups: AvailableGroupSummary[] = rooms
    .filter((r) => r.kind === "ongoing" && !inIds.has(r.id))
    .map((r) => {
      const sid = r.space ?? 1;
      return {
        room: r.id,
        name: r.name,
        spaceId: sid,
        spaceName: spaceNameFor(spaces, sid, homeSpaceName),
        memberCount: 1 + (r.agents?.length ?? 0),
        defaultSharePastMessages: sid === homeSpaceId,
        wouldJoinAsGuest: sid !== homeSpaceId,
      };
    });
  return {
    id: agentId,
    name: row?.name ?? agentId,
    active: row?.enabled ?? true,
    availabilityStatus: row?.enabled === false ? "offline" : "active",
    homeSpaceId,
    homeSpaceName,
    dmRoomId: row?.dmRoomId ?? row?.room ?? null,
    principal: "owner",
    principalKind: row?.principalKind ?? "internal_specialist",
    notifications: "all",
    counts: { threads: 0, media: 0, memory: 0, starred: 0 },
    appsTools: { count: 0, items: [] },
    approvalsLimits: {
      summary: "Ask outward",
      pendingApprovals: row?.pendingApprovals ?? 0,
      escalationPolicy: row?.escalationPolicy ?? "one_hop",
      maxConcurrentThreads: row?.maxConcurrentThreads ?? 4,
      workerShell: false,
      exemptionsCount: 0,
    },
    modelCompute: { label: "Auto" },
    monthlyLimit: {
      brake: "ok",
      limitCents: row?.budgetLimitCents ?? null,
      spentCents: row?.budgetSpentCents ?? 0,
      reservedCents: 0,
      periodMonth: "",
    },
    groupsInCommon,
    availableGroups,
  };
}
