import { formatRunningFor, type LiveAgentWorkItem, type LiveWorkInput } from "./liveAgentWork.js";
import { type AgentsDesktopHost, type AgentsDesktopUiKit } from "./types.js";
export { formatRunningFor };
export interface LiveAgentPillProps {
    items?: readonly LiveAgentWorkItem[];
    workInput?: LiveWorkInput;
    activeRoomId?: number | null;
    islandVisible?: boolean;
    host?: AgentsDesktopHost;
    ui?: Partial<AgentsDesktopUiKit>;
}
/** The sidebar's ambient pill showing currently running agent work. */
export declare function LiveAgentPill(props: LiveAgentPillProps): import("react").JSX.Element;
/** Compact rail dot variant of {@link LiveAgentPill}. */
export declare function LiveAgentRailDot(props: LiveAgentPillProps): import("react").JSX.Element;
