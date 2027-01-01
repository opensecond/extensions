import { type LabDesktopHost, type LabDesktopUiKit } from "./types.js";
export interface LabReplayViewProps {
    readonly days: number;
    readonly host?: Pick<LabDesktopHost, "api" | "preview">;
    readonly ui?: Pick<LabDesktopUiKit, "Badge" | "Button" | "Icon">;
}
/** Sliders over the current thresholds; each change replays the window in the server's pure-Rust replay. */
export declare function LabReplayView({ days, host, ui }: LabReplayViewProps): import("react").JSX.Element;
