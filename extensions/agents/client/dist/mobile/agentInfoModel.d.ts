import type { AgentAvailabilityStatus, AgentEscalationPolicy, AgentMode, AgentMonthlyLimitSummary, BudgetBrakeStatus, NotificationMode } from "@opensecond/api-types";
export declare const NOTIFICATION_OPTIONS: readonly {
    value: NotificationMode;
    label: string;
}[];
export declare const ESCALATION_OPTIONS: readonly {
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
export declare function notificationLabel(mode: NotificationMode): string;
/** Canonical UI badge label for turn-taking mode (`active`, `listen` -> Smart, `mention` -> @only). */
export declare function modeBadgeLabel(mode: AgentMode | (string & {}) | null | undefined): string;
/** One-line description for canonical turn-taking mode. */
export declare function modeDescription(mode: AgentMode): string;
/** Human-readable availability status label. */
export declare function availabilityLabel(status: AgentAvailabilityStatus | (string & {}) | null | undefined): string;
/** Canonical v1 defaults when adding an agent to a group channel. */
export declare function defaultJoinOptions(isCrossSpaceGuest: boolean): {
    mode: AgentMode;
    sharePastMessages: boolean;
};
