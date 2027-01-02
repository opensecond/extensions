/** Closed-loop feedback outcomes supported by `opensecond/proactive`. */
export type ProactiveFeedbackOutcome = "helpful" | "acted" | "snoozed" | "noisy" | "wrong";
/** Auditable proactive decision entry returned by `/api/plugins/proactive/timeline`. */
export interface ProactiveTimelineEntry {
    readonly id: string;
    readonly signal_id: string;
    readonly space: string;
    readonly source: string;
    readonly title: string;
    readonly action: string;
    readonly suppression?: string | null;
    readonly rationale: string;
    readonly score: number;
    readonly harness?: string | null;
    readonly external_ref?: string | null;
    readonly created_at: number;
}
/** Summary payload returned by `GET /api/plugins/proactive/status`. */
export interface ProactiveStatusView {
    readonly proactive_enabled: boolean;
    readonly space: string;
    readonly pending_briefing_items: number;
    readonly recent_suppressions: number;
    readonly recent_dispatches: number;
    readonly legacy_archived_rows: number;
}
