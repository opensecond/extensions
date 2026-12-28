import type { BrowserInfo, BrowserSession, BrowserTab } from "@opensecond/api-types";
import type { ClientLiveEvent } from "@opensecond/client-kernel";
/** Wire value reported in `BrowserInfo.control` when the workspace owner drives the browser. */
export declare const BROWSER_OWNER_CONTROL = "owner";
/** Wire value reported in `BrowserSession.mode` when this device holds interactive control. */
export declare const BROWSER_CONTROL_MODE = "control";
/** Wire value reported in `BrowserSession.mode` when this device is viewing read-only. */
export declare const BROWSER_VIEW_MODE = "view";
/** Semantic display tone for the live Browser status badge. */
export type BrowserSessionTone = "waiting" | "you" | "agent" | "idle";
/** Text and semantic tone descriptor for displaying Browser control status. */
export interface BrowserStatusDisplay {
    readonly text: string;
    readonly tone: BrowserSessionTone;
}
/** Returns `true` when this device holds owner control (or control has not yet been claimed by a specific device). */
export declare function isBrowserControlledByDevice(info: Pick<BrowserInfo, "control" | "device">, device: string | null): boolean;
/** Returns `true` when the assistant handed control to the owner and no device has claimed it yet. */
export declare function isBrowserHandoffUnclaimed(info: Pick<BrowserInfo, "control" | "device">): boolean;
/** Returns `true` when the browser is paused waiting on the owner on this device. */
export declare function isBrowserWaitingOnOwner(info: Pick<BrowserInfo, "control" | "device" | "handoff">, device: string | null): boolean;
/** Returns `true` when the session advertises a non-empty live-view stream URL. */
export declare function isBrowserSessionAvailable(session: Pick<BrowserSession, "url"> | null | undefined): boolean;
/** Returns `true` when the session has an available URL and interactive control mode. */
export declare function isBrowserSessionInteractive(session: Pick<BrowserSession, "mode" | "url"> | null | undefined): boolean;
/** Formats the current live-view session access level into a concise label. */
export declare function formatBrowserSessionMode(session: Pick<BrowserSession, "mode" | "url"> | null | undefined): string;
/** Computes the status pill label and tone for the remote browser relative to `device`. */
export declare function formatBrowserStatus(info: Pick<BrowserInfo, "control" | "device" | "driver" | "handoff">, device: string | null): BrowserStatusDisplay;
/** Returns the currently active tab from `BrowserInfo`, if reported. */
export declare function getActiveBrowserTab(info: Pick<BrowserInfo, "tabs">): BrowserTab | undefined;
/** Extracts a concise site hostname or page title label for the active tab. */
export declare function extractBrowserSiteLabel(info: Pick<BrowserInfo, "tabs" | "url">): string;
/** Extracts a non-empty trimmed `device` string from a live Browser event payload when present. */
export declare function extractBrowserEventDevice(event: ClientLiveEvent): string | undefined;
