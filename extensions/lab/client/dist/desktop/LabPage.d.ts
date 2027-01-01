import { type LabDesktopHost, type LabDesktopUiKit } from "./types.js";
export interface LabPageProps {
    readonly host?: LabDesktopHost;
    readonly ui?: LabDesktopUiKit;
}
/** Developer Mode's Lab: Pipeline Trace, Scoreboard, Breakage Queue and 7-Day Replay. */
export declare function LabPage({ host, ui }: LabPageProps): import("react").JSX.Element;
