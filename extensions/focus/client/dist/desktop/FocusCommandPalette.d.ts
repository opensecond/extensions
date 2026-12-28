import type { FocusSummaryResponse } from "@opensecond/api-types";
import type { ClientLiveEvent } from "@opensecond/client-kernel/host";
import { type FocusClientLike, type FocusNavigationTarget, type FocusRailOpenDetail, type FocusSummaryStore } from "./primitives.js";
/** Pure command palette descriptor generated for Focus actions. */
export interface FocusPaletteCommand {
    readonly id: string;
    readonly label: string;
    readonly subtitle: string;
    readonly badge?: string;
    readonly keywords: string;
    readonly target: FocusNavigationTarget;
    readonly railOpen?: FocusRailOpenDetail;
}
/** Builds and filters Focus command palette entries for `activeRoom`, `query`, and `summary`. */
export declare function buildFocusPaletteCommands(options: {
    readonly activeRoom: number;
    readonly query?: string;
    readonly summary: FocusSummaryResponse | null;
}): FocusPaletteCommand[];
/** Props for the Desktop `command.palette` Focus items. */
export interface FocusCommandPaletteProps {
    readonly activeRoom?: number;
    readonly query?: string;
    readonly onClose?: () => void;
    readonly summary?: FocusSummaryResponse | null;
    readonly summaryStore?: FocusSummaryStore;
    readonly client?: FocusClientLike | null;
    readonly events?: readonly ClientLiveEvent[];
    readonly onNavigate?: (target: FocusNavigationTarget) => void;
    readonly onDispatchFocusRailOpen?: (detail: FocusRailOpenDetail) => void;
}
/** Desktop `command.palette` items injected into Spotlight for navigating Focus frames, rail, and settings. */
export declare function FocusCommandPalette({ activeRoom, query, onClose, summary: summaryProp, summaryStore, client, events, onNavigate, onDispatchFocusRailOpen, }: FocusCommandPaletteProps): import("react").JSX.Element | null;
export default FocusCommandPalette;
