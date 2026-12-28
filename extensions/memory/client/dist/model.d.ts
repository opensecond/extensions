import type { MemoryCueView, MemoryFactsStatsView, MemoryLearningStatsView, MemoryMnemonicSummaryView, MemoryRetentionItemView, MemorySummaryResponse } from "@opensecond/api-types";
/** Platform-neutral semantic tone for Memory grounding, revision, and retention statuses. */
export type MemoryStatusTone = "success" | "warn" | "danger" | "neutral";
/** Formats confirmed vs. total facts, matching Desktop's Memory settings KPI. */
export declare function formatMemoryFactsKpi(facts: Pick<MemoryFactsStatsView, "confirmed" | "total">): string;
/** Formats lesson and active trial rule counts, matching Desktop's Memory settings KPI. */
export declare function formatMemoryLearningKpi(learning: Pick<MemoryLearningStatsView, "lessons" | "activeTrials">): string;
/** Formats active cue count and served frame count, matching Desktop's Memory settings KPI. */
export declare function formatMemoryActiveCuesKpi(summary: Pick<MemorySummaryResponse, "cuesCount" | "contextFramesServed">): string;
/** Filters memory cues visible in the active Space, matching Desktop's Memory sidebar section. */
export declare function filterVisibleMemoryCues(cues: readonly MemoryCueView[], activeSpaceId?: number | null): MemoryCueView[];
/** Formats a memory cue subtitle from its linked fact or room scope. */
export declare function formatMemoryCueSubtitle(cue: Pick<MemoryCueView, "factId" | "roomId">): string;
/** Formats the open conflicts badge label with singular/plural grammar. */
export declare function formatMemoryOpenConflictsLabel(openConflicts: number): string;
/** Formats the FSRS-5 due and fading alert badge label. */
export declare function formatMemoryRetentionAlertLabel(mnemonic: Pick<MemoryMnemonicSummaryView, "dueItems" | "belowThresholdItems">): string;
/** Returns `true` when the Memory summary contains open conflicts, due/fading items, or superseded facts. */
export declare function hasMemoryCognitionAlerts(summary: Pick<MemorySummaryResponse, "cognition" | "mnemonic" | "facts"> | null | undefined): boolean;
/** Formats the Memory sidebar empty/loading line. */
export declare function formatMemorySidebarEmptyLabel(summary: Pick<MemorySummaryResponse, "facts"> | null | undefined): string;
/** Maps a grounding, revision, or retention status string onto a semantic tone. */
export declare function getMemoryStatusTone(status: string): MemoryStatusTone;
/** Formats a 0..1 ratio as a rounded percentage string, or `"—"` when unavailable. */
export declare function formatMemoryPercent(value: number | null | undefined): string;
/** Formats a grounding status identifier into a human-readable label. */
export declare function formatMemoryGroundingStatusLabel(status: string): string;
/** Formats retrievability, priority floor, stability, and difficulty metrics for an FSRS-5 retention item. */
export declare function formatMemoryRetentionMetricsLabel(item: Pick<MemoryRetentionItemView, "retrievability" | "priorityFloor" | "stabilityDays" | "difficulty">): string;
/** Formats review count, lapses, and optional overdue duration for an FSRS-5 retention item. */
export declare function formatMemoryRetentionReviewSummary(item: Pick<MemoryRetentionItemView, "reviewCount" | "lapses" | "overdueDays">): string;
