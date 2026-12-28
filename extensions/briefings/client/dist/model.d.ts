import type { BriefingsConfigView, BriefingsPrepView, BriefingsSummaryResponse } from "@opensecond/api-types";
/** Sums pending trial rules, untriaged candidates, and pending facts shown on the Briefings card. */
export declare function countBriefingsPendingReviews(summary: Pick<BriefingsSummaryResponse, "pendingTrialsCount" | "untriagedCandidatesCount" | "pendingFactsCount">): number;
/** Formats active vs. total meeting preps, matching Desktop's Briefings settings KPI. */
export declare function formatBriefingsActivePrepsLabel(summary: Pick<BriefingsSummaryResponse, "activePrepsCount" | "totalPrepsCount">): string;
/** Formats the last nightly review badge label when present, or `null` otherwise. */
export declare function formatBriefingsLastNightlyLabel(config: Pick<BriefingsConfigView, "lastNightlyRunDay">): string | null;
/** Formats a digest kind identifier into a human-readable label. */
export declare function formatBriefingsDigestKindLabel(kind: string): string;
/** Formats a meeting prep subtitle from its local time and optional location, matching Desktop's sidebar row. */
export declare function formatBriefingsPrepSubtitle(prep: Pick<BriefingsPrepView, "localTime" | "location">): string;
/** Formats the Briefings sidebar status line for loading, empty, and active states. */
export declare function formatBriefingsSidebarStatusLabel(summary: Pick<BriefingsSummaryResponse, "activePrepsCount"> | null | undefined): string;
/** Returns `true` when at least one active meeting prep is present in the summary. */
export declare function hasActiveBriefingsPreps(summary: Pick<BriefingsSummaryResponse, "activePreps"> | null | undefined): boolean;
