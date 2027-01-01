import type { Approval, Issue } from "@opensecond/api-types";
import { type DecisionGate, type NeedsHorizon, type RiskTier } from "../../needs.js";
import { type TasksMobileHostBridge } from "../host.js";
/** Normalized item rendered in [`NeedsYouScreen`]. */
export interface MobileNeedsItem {
    readonly id: string;
    readonly kind: "approval" | "task";
    readonly title: string;
    readonly question: string;
    readonly context: string | null;
    readonly agentName: string;
    readonly agentRole: string;
    readonly askedAt: string | null;
    readonly horizon: NeedsHorizon;
    readonly gate: DecisionGate;
    readonly tier: RiskTier;
    readonly tierReason: string | null;
    readonly projectId: number | null;
    readonly projectName: string | null;
    readonly options: readonly string[];
    readonly approval?: Approval;
    readonly task?: Issue;
}
/** Props for [`NeedsYouScreen`]. */
export interface NeedsYouScreenProps {
    readonly host?: TasksMobileHostBridge;
    readonly initialProjectId?: number | null;
}
/**
 * Full Mobile Needs You triage screen powered by `../needs.js`:
 * - Uses injected `NeedsYouHeader`, `HoldToConfirmButton` (Tier 3 safety gate), and `MintUndoStrip` (5s undo)
 * - Supports Decision-Weight filters (`All`, `Quick`, `Choices`, `Only you`), project chips, and Deck/List modes
 * - Handles both pending `Approval` requests and `waiting` task decisions
 */
export declare function NeedsYouScreen({ host: hostOverride, initialProjectId }: NeedsYouScreenProps): import("react").JSX.Element;
export default NeedsYouScreen;
