/** A gate stage a Lab receipt comes from. */
export type LabStage = "perceive" | "ground" | "revision" | "focus" | "wake" | "compact";
/** The owner's verdict on a Lab receipt. */
export type LabVerdict = "right" | "wrong_should_wake" | "wrong_stay_quiet" | "wrong_cluster" | "wrong_revision";
/** Semantic badge tone returned by Lab receipt tone helpers. */
export type LabBadgeTone = "neutral" | "accent" | "focal" | "success" | "warn" | "danger" | "info";
/** One named number behind a decision, with the cutoff it was compared to, if any. */
export interface LabNumber {
    key: string;
    value: number;
    threshold?: number | null;
}
/** One named fact behind a decision (a dialogue act, a reason, a frame). */
export interface LabFact {
    key: string;
    value: string;
}
/** A kept owner label for a Lab receipt. */
export interface LabLabel {
    receiptId: string;
    verdict: LabVerdict;
    at: number;
    note?: string | null;
}
/** Request body for `POST /api/lab/labels`. */
export interface LabLabelRequest {
    receiptId: string;
    verdict: LabVerdict;
    note?: string | null;
}
/** Response body for `GET /api/lab/labels`. */
export interface LabLabels {
    labels: LabLabel[];
}
/** One gate receipt with the numbers and facts behind it. */
export interface LabReceipt {
    id: string;
    stage: LabStage;
    at: number;
    roomId?: number | null;
    messageId?: number | null;
    decision: string;
    acted: boolean;
    gateDecision: boolean;
    summary: string;
    anomaly: boolean;
    numbers: LabNumber[];
    facts: LabFact[];
    label?: LabLabel | null;
}
/** Whether a stage's receipts could be read, and how many there are in the window. */
export interface LabSource {
    stage: LabStage;
    receipts: number;
    live: boolean;
}
/** The thresholds the gates decide with (or a replay's candidates). */
export interface LabThresholds {
    tauLow: number;
    tauHigh: number;
    minMutationMargin: number;
    stickinessKappa: number;
    attachThreshold: number;
    minMargin: number;
    newTopicThreshold: number;
    calibrationN: number;
}
/** Response body for `GET /api/lab/trace`. */
export interface LabTrace {
    days: number;
    since: number;
    total: number;
    receipts: LabReceipt[];
    sources: LabSource[];
    thresholds: LabThresholds;
}
/** Query parameters for `GET /api/lab/trace`. */
export interface LabTraceQuery {
    stage?: LabStage;
    q?: string;
    anomalies?: boolean;
    unlabeled?: boolean;
    decisions?: boolean;
    message?: number;
    days?: number;
    limit?: number;
}
/** Perceive's cascade over the window. */
export interface LabPerceiveScore {
    decisions: number;
    accept: number;
    escalate: number;
    abstain: number;
    saturated: number;
    meanConfidence?: number | null;
    meanLatencyMs?: number | null;
}
/** Focus's routings over the window. */
export interface LabFocusScore {
    events: number;
    routed: number;
    attach: number;
    switches: number;
    candidates: number;
    abstain: number;
    meanPosterior?: number | null;
}
/** Beliefs (Ground + Revision) over the window, and its kept state. */
export interface LabBeliefsScore {
    receipts: number;
    withdrawn: number;
    alreadyClosed: number;
    mayBeStale: number;
    linkedEntities: number;
    openAsks: number;
    activeClaims: number;
    heldClaims: number;
    revisions: number;
    invalidations: number;
    contested: number;
}
/** The event turns the assistant was woken for. */
export interface LabWakeScore {
    eventTurns: number;
    quietTurns: number;
    noReplyRate?: number | null;
    gated?: number;
    wouldSkip?: number;
    saved?: number;
    missed?: number;
    held?: number;
}
/** Context compaction metrics over the window. */
export interface LabCompactScore {
    turns?: number;
    scored?: number;
    fired?: number;
    acted?: number;
    predictedSavingUsd?: number;
    shadowTokensPerTurn?: number | null;
    shadowCacheHitRate?: number | null;
    activeTokensPerTurn?: number | null;
    activeCacheHitRate?: number | null;
}
/** How the owner's labels judge the gates. */
export interface LabLabelScore {
    labeled: number;
    right: number;
    wrong: number;
    agreement?: number | null;
    precision?: number | null;
    recall?: number | null;
}
/** The gates against an equal-budget random pick from the same candidates. */
export interface LabBaseline {
    candidates: number;
    budget: number;
    seed: number;
    gatePrecision?: number | null;
    randomPrecision?: number | null;
    baseRate?: number | null;
    gateLabeled: number;
    randomLabeled: number;
}
/** Response body for `GET /api/lab/scoreboard`. */
export interface LabScoreboard {
    days: number;
    since: number;
    receipts: number;
    perceive: LabPerceiveScore;
    focus: LabFocusScore;
    beliefs: LabBeliefsScore;
    wake: LabWakeScore;
    compact?: LabCompactScore;
    labels: LabLabelScore;
    baseline: LabBaseline;
    thresholds: LabThresholds;
}
/** Counts of each decision, before or after a replay. */
export interface LabDecisionCounts {
    accept: number;
    escalate: number;
    abstain: number;
    attach: number;
    switches: number;
    candidates: number;
    focusAbstain: number;
}
/** One receipt a replay decides differently. */
export interface LabFlip {
    receiptId: string;
    stage: LabStage;
    before: string;
    after: string;
    value?: number | null;
    verdict?: LabVerdict | null;
}
/** Request body for `POST /api/lab/replay`. */
export interface LabReplayRequest {
    days?: number | null;
    tauLow?: number | null;
    tauHigh?: number | null;
    minMutationMargin?: number | null;
    stickinessKappa?: number | null;
    attachThreshold?: number | null;
    minMargin?: number | null;
    newTopicThreshold?: number | null;
}
/** Response body for `POST /api/lab/replay`. */
export interface LabReplay {
    days: number;
    since: number;
    elapsedMicros: number;
    current: LabThresholds;
    candidate: LabThresholds;
    replayed: number;
    exact: number;
    before: LabDecisionCounts;
    after: LabDecisionCounts;
    changed: number;
    flips: LabFlip[];
    precisionBefore?: number | null;
    precisionAfter?: number | null;
    labeled: number;
}
/** Structural subset of a chat message needed to resolve the prompt that triggered a reply. */
export interface LabChatMsgLike {
    readonly id: number;
    readonly mine?: boolean;
    readonly event?: unknown;
}
/** The message a reply answered: the last one from the person (or an event) before it. */
export declare function promptOf(chat: readonly LabChatMsgLike[] | undefined, answerId: number): number | null;
