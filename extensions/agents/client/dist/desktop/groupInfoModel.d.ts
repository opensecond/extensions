import type { AgentAvailabilityStatus, AgentEscalationPolicy, AgentInfoResponse, AgentMode, AgentMonthlyLimitSummary, BudgetBrakeStatus, NotificationMode, OpenSecondState, SpaceView } from "@opensecond/api-types";
/** Canonical UI badge label for turn-taking mode (`active`, `listen` -> Smart, `mention` -> @only). */
export declare function modeBadgeLabel(mode: AgentMode | null | undefined): string;
export declare function modeDescription(mode: AgentMode): string;
export declare function availabilityLabel(status: AgentAvailabilityStatus | null | undefined): string;
export declare function availabilityDotColor(status: AgentAvailabilityStatus | null | undefined): string;
export declare const CANONICAL_MODE_OPTIONS: readonly {
    value: AgentMode;
    label: string;
}[];
export declare const NOTIFICATION_MODE_OPTIONS: readonly {
    value: NotificationMode;
    label: string;
}[];
export declare const ESCALATION_POLICY_OPTIONS: readonly {
    value: AgentEscalationPolicy;
    label: string;
}[];
export declare const LIMIT_PRESETS: readonly {
    label: string;
    cents: number | null;
}[];
export declare function formatUsdFromCents(cents: number): string;
export declare function formatMonthlyLimitSummary(limit: AgentMonthlyLimitSummary): string;
export declare function brakeLabel(brake: BudgetBrakeStatus): string;
/** Builds a preview fallback `AgentInfoResponse` from workspace state when offline or in preview mode. */
export declare function buildPreviewAgentInfo(agentId: string, state: Pick<OpenSecondState, "agents" | "rooms"> | null | undefined, spaces: readonly SpaceView[]): AgentInfoResponse;
