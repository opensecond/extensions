import type { DelegationGroupBlockChild } from "@opensecond/api-types";
import { type AgentsDesktopHost, type AgentsDesktopUiKit } from "./types.js";
export interface DelegationChildSlideOverProps {
    child: DelegationGroupBlockChild | null;
    roomId: number;
    onClose: () => void;
    onCanceled?: (threadId: number) => void;
    host?: AgentsDesktopHost;
    ui?: Partial<AgentsDesktopUiKit>;
}
/** Slide-over drawer inspecting one delegated child Thread without leaving the parent Thread. */
export declare function DelegationChildSlideOver({ child, roomId, onClose, onCanceled, host: hostOverride, ui: uiOverride, }: DelegationChildSlideOverProps): import("react").JSX.Element | null;
