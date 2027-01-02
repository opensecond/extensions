import { type AgentRow, type DelegationGroupBlock } from "@opensecond/api-types";
import { type AgentsMobileUiKit } from "./types.js";
export interface DelegationGroupCardProps {
    readonly block: DelegationGroupBlock;
    readonly agents?: readonly AgentRow[];
    readonly onOpenThread?: (threadId: number) => void;
    readonly onCancelGroup?: (parentThreadId: number) => void | Promise<void>;
    readonly canceling?: boolean;
    readonly ui?: AgentsMobileUiKit;
}
/** Calm inline rollup card for parallel delegated child Threads, styled with Morning/Evening tokens. */
export declare function DelegationGroupCard({ block, agents, onOpenThread, onCancelGroup, canceling, ui: uiOverride, }: DelegationGroupCardProps): import("react").JSX.Element;
