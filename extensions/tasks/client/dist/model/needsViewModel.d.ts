import type { ApprovalState, NeedKind } from "@opensecond/api-types";
export type DecisionGate = "approve" | "choose" | "handoff" | "verify";
export type RiskTier = 1 | 2 | 3;
export type DecisionWeightFilter = "all" | "quick" | "choices" | "only-you";
export type NeedsHorizon = "blocking" | "today" | "week" | "month" | "later";
export declare const HORIZON_RANK: Readonly<Record<NeedsHorizon, number>>;
export interface NeedsApprovalLike {
    kind: string;
    summary?: string | null;
    target?: string | null;
    text?: string | null;
    amountCents?: number | null;
    amountCurrency?: string | null;
    state?: string | null;
    waitsOnOwner?: boolean | null;
}
export interface NeedsDecisionLike {
    kind?: string | null;
    question?: string | null;
    context?: string | null;
    draft?: string | null;
    choices?: readonly unknown[] | null;
}
export interface InferDecisionGateInput {
    source: "task" | "approval";
    needKind?: NeedKind | null;
    decision?: NeedsDecisionLike | null;
    approval?: NeedsApprovalLike | null;
    title?: string | null;
}
export interface ClassifyNeedsRiskTierInput {
    source: "task" | "approval";
    gate?: DecisionGate;
    approval?: NeedsApprovalLike | null;
    title?: string | null;
    decision?: NeedsDecisionLike | null;
}
export interface NeedsRiskTierResult {
    tier: RiskTier;
    reason: string | null;
}
export interface DecisionWeightTarget {
    tier: RiskTier;
    gate: DecisionGate;
}
export interface DecisionFailureInfo {
    message: string;
    refresh: boolean;
}
export interface PendingNeedsItemLike {
    id?: string;
    horizon?: NeedsHorizon | null;
    deferred?: boolean;
    paused?: boolean;
}
export interface PendingNeedsCountInput {
    items?: readonly PendingNeedsItemLike[] | null;
    approvals?: readonly {
        id?: number | string;
        state?: string | null;
        waitsOnOwner?: boolean | null;
    }[] | null;
    resolvedIds?: ReadonlySet<string>;
}
/** Infers the decision gate for a pending task ask or approval request. */
export declare function inferDecisionGate(input: InferDecisionGateInput): DecisionGate;
/** Classifies a task ask or approval request into its risk tier and optional Tier 3 explanation. */
export declare function classifyNeedsRiskTier(input: ClassifyNeedsRiskTierInput): NeedsRiskTierResult;
/** Comparator ordering needs horizons from most urgent (`blocking`) to least (`later`). */
export declare function compareNeedsHorizon(a: NeedsHorizon, b: NeedsHorizon): number;
/** Checks whether an item matches the active decision-weight filter. */
export declare function matchesDecisionWeightFilter(item: DecisionWeightTarget, filter: DecisionWeightFilter): boolean;
/** Returns true when an approval state represents a pending request. */
export declare function isPendingApprovalState(state: ApprovalState | null | undefined): boolean;
/** Explains why a decision or withdrawal failed and whether the client should refresh the request. */
export declare function formatDecisionFailureReason(error: unknown): DecisionFailureInfo;
/** Counts active pending needs across items and approvals, excluding deferred/paused/later and duplicate IDs. */
export declare function countPendingNeeds(input: PendingNeedsCountInput | null | undefined): number;
