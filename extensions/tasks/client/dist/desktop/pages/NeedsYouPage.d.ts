import { type TasksDesktopHostBridge } from "../host.js";
export interface NeedsYouPageProps {
    readonly agentId?: string;
    readonly host?: TasksDesktopHostBridge;
}
/**
 * Needs You inbox powered by `classifyNeedsRiskTier`, `compareNeedsHorizon`, and `countPendingNeeds`:
 * inline decision/ask/approval cards with risk-tier badges, hold-to-confirm, and undo strip.
 */
export declare function NeedsYouPage({ agentId, host: hostProp }: NeedsYouPageProps): import("react").JSX.Element;
