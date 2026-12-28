import type { FocusFrameView, FocusRoomStateResponse, FocusStepView } from "@opensecond/api-types";
import type { ClientLiveEvent, HostUiBridge } from "@opensecond/client-kernel/host";
import type { RoomFocusStateProvider } from "../store.js";
import { type FocusClientLike, type FocusNavigationTarget, type FocusThreadTarget } from "./primitives.js";
/** Returns sorted steps belonging to `activeFrameId`. */
export declare function getActiveFocusSteps(roomState: FocusRoomStateResponse | null, activeFrameId: string | undefined): FocusStepView[];
/** Returns open paused/background frames ordered by return-stack position first. */
export declare function getPausedFocusFrames(roomState: FocusRoomStateResponse | null, activeFrame: FocusFrameView | undefined): FocusFrameView[];
/** Props for the Desktop `chat.rightRail` Focus inspector. */
export interface FocusRightRailProps {
    readonly roomId?: number;
    readonly store: RoomFocusStateProvider;
    readonly client?: FocusClientLike | null;
    readonly preview?: boolean;
    readonly forceExpanded?: boolean;
    readonly initialOpenCreate?: boolean;
    readonly events?: readonly ClientLiveEvent[];
    readonly eventsBoundToStore?: boolean;
    readonly onClose?: () => void;
    readonly onNavigate?: (target: FocusNavigationTarget) => void;
    readonly onOpenThread?: (target: FocusThreadTarget) => void;
    readonly ui?: HostUiBridge;
}
/** Desktop `chat.rightRail` component: the room's active Focus frame with its steps, and paused frames to resume. */
export declare function FocusRightRail({ roomId, store, client, preview, forceExpanded, initialOpenCreate, events, eventsBoundToStore, onClose, onNavigate, onOpenThread, ui, }: FocusRightRailProps): import("react").JSX.Element;
export default FocusRightRail;
