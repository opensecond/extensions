import type { BrowserMobileUiKit } from "./BrowserBar.js";
/** Keyboard relay row used while driving the remote browser from a mobile device. */
export declare function DriveKeys({ uiKit, run }: {
    readonly uiKit: BrowserMobileUiKit;
    readonly run: (script: string) => void;
}): import("react").JSX.Element;
