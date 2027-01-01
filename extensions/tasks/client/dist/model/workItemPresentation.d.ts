import type { Artifact, Decision, Issue, RoomRow, ThreadDetail, ThreadSummary, WorkAssignment, WorkItemChildView, WorkItemDetail, WorkItemSummary, WorkStatus } from "@opensecond/api-types";
import type { MirrorThreadRecord } from "./types.js";
import { DEFAULT_DONE_WINDOW_DAYS, type ProjectedIssuesBoard, type WorkItemSearchHit } from "./workItemSelectors.js";
/** The four visible board stages in Issues PR 5 (no Backlog column or drawer). */
export declare const PR5_BOARD_STAGES: readonly ["todo", "working", "in_review", "done"];
export type Pr5BoardStage = (typeof PR5_BOARD_STAGES)[number];
/** Display labels for the four visible board stages. */
export declare const PR5_STAGE_LABELS: Readonly<Record<Pr5BoardStage, string>>;
/** Exact empty-stage copy from the approved PR 5 build note (no trailing period). */
export declare const PR5_EMPTY_STAGE_COPY: Readonly<Record<Pr5BoardStage, string>>;
export type Pr5GlyphKind = "ok" | "hand" | "go" | "need" | "ask" | "x" | "q" | "hollow" | "bad";
export interface Pr5BoardCounts {
    todo: number;
    working: number;
    inReview: number;
    done: number;
    openTotal: number;
    needsYouCount: number;
}
export interface WorkItemMetaEntry {
    threadId: number;
    key: string | null;
    title: string;
    taskId: number | null;
    decision: Decision | null;
    action: string | null;
    artifacts: readonly Artifact[];
    roomLastAt: string | null;
}
export interface WorkItemMetaIndex {
    byThreadId: Map<number, WorkItemMetaEntry>;
    byKey: Map<string, WorkItemMetaEntry>;
}
export interface BuildWorkItemMetaIndexInput {
    threads?: readonly (MirrorThreadRecord | ThreadSummary | ThreadDetail)[];
    issues?: readonly Issue[] | null;
    rooms?: readonly RoomRow[] | null;
}
export interface Pr5NeedsBannerItem {
    threadId: number;
    key: string;
    questionTitle: string;
    issueTitle: string;
}
export interface Pr5BoardCardView {
    threadId: number;
    key: string;
    stage: Pr5BoardStage;
    title: string;
    statusText: string;
    glyph: Pr5GlyphKind;
    isAmberCard: boolean;
    isNeedsYou: boolean;
    isFailed: boolean;
    wrapStatusLine: boolean;
    lead: WorkAssignment | null;
    visibleHelpers: WorkAssignment[];
    extraHelperCount: number;
    cornerLabel: string;
    isRegressionCorner: boolean;
    isBuildCorner: boolean;
    needsBannerItem: Pr5NeedsBannerItem | null;
}
export interface Pr5AmberBoxButton {
    id: string;
    label: string;
    kind: "primary" | "secondary";
    action: "accept" | "ask_changes" | "pick_choice" | "cancel_issue" | "add_work";
    choice?: string;
}
export interface Pr5AmberBoxView {
    kind: "decision" | "accept" | "all_canceled_no_lead";
    title: string;
    body: string;
    attachmentLabel: string | null;
    equalWeight: boolean;
    buttons: Pr5AmberBoxButton[];
}
export interface Pr5ProofRowView {
    id: string;
    glyph: Pr5GlyphKind;
    label: string;
    checkId: number | null;
    required: boolean;
    waivable: boolean;
}
export interface Pr5FinishLinePartView {
    threadId: number;
    key: string;
    title: string;
    stage: WorkStatus;
    lead: WorkAssignment | null;
    faceTone: "done" | "hand" | "go" | "need" | "x" | "todo" | "rev" | "bad";
    cornerGlyph: "ok" | "hand" | "x" | "hollow" | "bad" | null;
    subtitle: string;
    proofRows: Pr5ProofRowView[];
    githubCaption: string | null;
    isCanceled: boolean;
    isMuted: boolean;
    isOptional: boolean;
    connectsToNext: "solid_ok" | "dashed" | null;
}
export interface Pr5OwnerAcceptedRowView {
    checkId: number;
    glyph: Pr5GlyphKind;
    label: string;
    subtitle: string;
    connectsToFinish: "solid_ok" | "dashed";
}
export interface Pr5RegressionChipView {
    kind: "found" | "of";
    label: string;
    targetThreadId: number;
    targetKey: string;
}
export interface Pr5BuildChipView {
    label: string;
    isShipped: boolean;
}
export interface Pr5IssueDetailView {
    threadId: number;
    key: string;
    title: string;
    stage: WorkStatus;
    stageIndex: number;
    stageBarTone: "verified_done" | "active";
    lead: WorkAssignment | null;
    helpers: WorkAssignment[];
    sentence: {
        bold: string;
        rest: string;
    } | null;
    amberBox: Pr5AmberBoxView | null;
    parts: Pr5FinishLinePartView[];
    parentProofRows: Pr5ProofRowView[];
    parentGithubCaption: string | null;
    showRuleBeforeFinish: boolean;
    ownerAcceptedRow: Pr5OwnerAcceptedRowView | null;
    finishRow: {
        glyph: Pr5GlyphKind;
        title: string;
        subtitle: string;
        showCloseByHand: boolean;
    };
    buildChip: Pr5BuildChipView | null;
    regressionChip: Pr5RegressionChipView | null;
    lastMoveLine: string | null;
    composerPlaceholder: string;
    canCancel: boolean;
    allRequiredCanceled: boolean;
}
export interface Pr5OlderIssueRowView {
    threadId: number;
    key: string;
    title: string;
    subtitle: string;
    glyph: Pr5GlyphKind;
    stage: WorkStatus;
}
/** Formats clock time like `"9:41 AM"`. */
export declare function formatWorkItemTime(iso: string | null | undefined): string;
/**
 * Formats a day label per `build-note.md` §5:
 * - Today -> `"at 9:41 AM"` (when `todayMode === "at_time"`, default) or `"today"` or `"Today"`
 * - Yesterday -> `"yesterday"` / `"Yesterday"`
 * - Within 6 days -> weekday name (`"Tuesday"`)
 * - Older -> `"December 18"`
 */
export declare function formatWorkItemDay(iso: string | null | undefined, nowMs?: number, options?: {
    todayMode?: "at_time" | "today" | "Today";
    capitalizeYesterday?: boolean;
}): string;
/** Formats `"Today, 9:41 AM"`, `"Tuesday, 4:12 PM"`, or `"December 18, 2:30 PM"`. */
export declare function formatWorkItemDayAndTime(iso: string | null | undefined, nowMs?: number): string;
/**
 * Joins `threads`, legacy `issues`, and `rooms` to resolve titles, open decisions, actions, and
 * artifacts because `WorkItemSummary` itself omits `title` and `decision`.
 */
export declare function buildWorkItemMetaIndex(input: BuildWorkItemMetaIndexInput): WorkItemMetaIndex;
/** Real stage counts derived strictly from the live board projection (no Backlog). */
export declare function computePr5BoardCounts(board: ProjectedIssuesBoard): Pr5BoardCounts;
/**
 * Returns `true` strictly when a `manual` closure came from an explicit `manual_close` event
 * (distinguishing user-initiated "Closed by hand" from legacy pre-evidence completions).
 */
export declare function isExplicitManualClose(item: WorkItemSummary | WorkItemDetail): boolean;
/**
 * Detects whether a work item or child deliverable has unconfirmed code-merge / CI proof so PR 5
 * can honestly say `"Merge not confirmed"` without surfacing PR numbers, CI counts, or GitHub labels.
 */
export declare function hasUnconfirmedCodeMerge(item: WorkItemSummary | WorkItemDetail | WorkItemChildView): boolean;
/** Projects one board card with PR 6 verified GitHub statuses and PR 7 strictly gated build corners. */
export declare function projectPr5BoardCard(item: WorkItemSummary, meta: WorkItemMetaEntry | undefined, options?: {
    nowMs?: number;
}): Pr5BoardCardView;
/** Projects full finish-line detail with PR 6 verified GitHub badges and PR 7 strictly gated build chip. */
export declare function projectPr5IssueDetail(detail: WorkItemDetail, meta: WorkItemMetaEntry | undefined, options?: {
    nowMs?: number;
    chiefName?: string;
}): Pr5IssueDetailView;
/** Projects search results for the `"Older issues"` panel/screen strictly within PR 5 scope. */
export declare function projectPr5OlderIssues(hits: readonly WorkItemSearchHit[], options?: {
    query?: string;
    nowMs?: number;
    doneWindowDays?: number;
}): Pr5OlderIssueRowView[];
export interface ProjectLegacyOlderIssuesFallbackOptions {
    spaceId?: number | null;
    query?: string;
    doneWindowDays?: number;
    nowMs?: number;
    excludeThreadIds?: ReadonlySet<number>;
}
/**
 * Fallback projection for legacy closed/archived tasks when threads lack `workItem` projections.
 * Strictly requires `iss.threadRoom != null` (never substitutes `TaskId` for `RoomId`) and never
 * leaks recent Done (`<= doneWindowDays`) or undated Done items into pre-search results.
 */
export declare function projectLegacyOlderIssuesFallback(issues: readonly Issue[], options?: ProjectLegacyOlderIssuesFallbackOptions): Pr5OlderIssueRowView[];
export { DEFAULT_DONE_WINDOW_DAYS };
