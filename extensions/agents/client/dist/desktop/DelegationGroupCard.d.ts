import type { DelegationGroupBlock } from "@opensecond/api-types";
import { type AgentsDesktopHost, type AgentsDesktopUiKit } from "./types.js";
export interface DelegationGroupCardProps {
    block: DelegationGroupBlock;
    roomId: number;
    onGroupUpdated?: () => void;
    host?: AgentsDesktopHost;
    ui?: Partial<AgentsDesktopUiKit>;
}
/** Calm inline rollup card for parallel delegated child Threads. */
export declare function DelegationGroupCard({ block, roomId, onGroupUpdated, host: hostOverride, ui: uiOverride }: DelegationGroupCardProps): import("react").JSX.Element;
