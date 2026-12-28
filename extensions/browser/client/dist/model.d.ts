import type { BrowserInfo, BrowserInput, BrowserSession, BrowserTab } from "@opensecond/api-types";
import type { ClientLiveEvent, HostStorage } from "@opensecond/client-kernel";
/** Wire value reported in `BrowserInfo.control` when the workspace owner drives the browser. */
export declare const BROWSER_OWNER_CONTROL = "owner";
/** Wire value reported in `BrowserSession.mode` when this device holds interactive control. */
export declare const BROWSER_CONTROL_MODE = "control";
/** Wire value reported in `BrowserSession.mode` when this device is viewing read-only. */
export declare const BROWSER_VIEW_MODE = "view";
/** Storage key for persisting the client's stable browser control device identifier. */
export declare const BROWSER_DEVICE_KEY = "opensecond.browser.deviceId";
/** Empty idle [`BrowserInfo`] state used when no session is active. */
export declare const EMPTY_BROWSER_INFO: BrowserInfo;
/** Semantic display tone for the live Browser status badge. */
export type BrowserSessionTone = "waiting" | "you" | "agent" | "idle";
/** Text and semantic tone descriptor for displaying Browser control status. */
export interface BrowserStatusDisplay {
    readonly text: string;
    readonly tone: BrowserSessionTone;
}
/** An IPv4 range expressed as its starting octets and prefix length. */
export interface Ipv4Range {
    readonly start: readonly [number, number, number, number];
    readonly bits: number;
    readonly why: string;
}
/** Private, loopback, and CGNAT IPv4 ranges allowed over plain HTTP on mobile ATS. */
export declare const privateIpv4Ranges: readonly Ipv4Range[];
/** Loopback and unique local IPv6 ranges allowed over plain HTTP. */
export declare const privateIpv6Ranges: readonly ["::1/128", "fc00::/7"];
/** Formats an [`Ipv4Range`] in CIDR notation. */
export declare const cidrOf: (range: Ipv4Range) => string;
/** Returns `true` when `host` is localhost or a loopback/private/CGNAT IP literal. */
export declare function isLocalHost(host: string): boolean;
/** Formats a numeric task identifier with a configurable prefix. */
export declare function formatBrowserTaskKey(id: number | string, prefix?: string): string;
/** Returns `true` when this device holds owner control (or control has not yet been claimed by a specific device). */
export declare function isBrowserControlledByDevice(info: Pick<BrowserInfo, "control" | "device">, device: string | null): boolean;
/** Alias matching mobile Browser modules. */
export declare const isMine: (info: Pick<BrowserInfo, "control" | "device">, device: string | null) => boolean;
/** Returns `true` when the assistant handed control to the owner and no device has claimed it yet. */
export declare function isBrowserHandoffUnclaimed(info: Pick<BrowserInfo, "control" | "device">): boolean;
/** Alias matching mobile Browser modules. */
export declare const isUnclaimed: (info: Pick<BrowserInfo, "control" | "device">) => boolean;
/** Returns `true` when the browser is paused waiting on the owner on this device. */
export declare function isBrowserWaitingOnOwner(info: Pick<BrowserInfo, "control" | "device" | "handoff">, device: string | null): boolean;
/** Alias matching mobile Browser modules. */
export declare const waitsOnYou: (info: Pick<BrowserInfo, "control" | "device" | "handoff">, device: string | null) => boolean;
/** Returns `true` when the session advertises a non-empty live-view stream URL. */
export declare function isBrowserSessionAvailable(session: Pick<BrowserSession, "url"> | null | undefined): boolean;
/** Returns `true` when the session has an available URL and interactive control mode. */
export declare function isBrowserSessionInteractive(session: Pick<BrowserSession, "mode" | "url"> | null | undefined): boolean;
/** Formats the current live-view session access level into a concise label. */
export declare function formatBrowserSessionMode(session: Pick<BrowserSession, "mode" | "url"> | null | undefined): string;
/** Human-readable status text describing who currently controls the remote browser. */
export declare function statusText(info: Pick<BrowserInfo, "control" | "device" | "driver" | "task">, device: string | null, taskKeyPrefix?: string): string;
/** Chat summary line shown while the browser waits on the owner, or `null` otherwise. */
export declare function handoffLine(info: BrowserInfo | null | undefined, device: string | null): string | null;
/** Computes the status pill label and tone for the remote browser relative to `device`. */
export declare function formatBrowserStatus(info: Pick<BrowserInfo, "control" | "device" | "driver" | "handoff" | "task">, device: string | null): BrowserStatusDisplay;
/** Computes the mobile status pill label and tone including task key when driving. */
export declare function browserStatus(info: Pick<BrowserInfo, "control" | "device" | "driver" | "handoff" | "task">, device: string | null, taskKeyPrefix?: string): BrowserStatusDisplay;
/** Display name for the teammate driving or handing off the browser. */
export declare const driverName: (info: Pick<BrowserInfo, "driver">) => string;
/** Returns the currently active tab from `BrowserInfo`, if reported. */
export declare function getActiveBrowserTab(info: Pick<BrowserInfo, "tabs">): BrowserTab | undefined;
/** Alias matching mobile Browser modules. */
export declare const activeTab: typeof getActiveBrowserTab;
/** Extracts a concise site hostname or page title label for the active tab. */
export declare function extractBrowserSiteLabel(info: Pick<BrowserInfo, "tabs" | "url">): string;
/** Alias matching mobile Browser modules. */
export declare const site: typeof extractBrowserSiteLabel;
/** Splits the active tab URL into highlighted site host and muted path suffix. */
export declare function addressParts(info: Pick<BrowserInfo, "tabs" | "url">): {
    readonly host: string;
    readonly rest: string;
};
/** Returns `true` when the active tab URL uses HTTPS. */
export declare const isSecure: (info: Pick<BrowserInfo, "tabs" | "url">) => boolean;
/** Full editable URL string for the active tab (empty for `about:blank`). */
export declare function address(info: Pick<BrowserInfo, "tabs" | "url">): string;
/** Splits an arbitrary URL string into host, path+query, and HTTPS flag. */
export declare function splitUrl(url: string): {
    readonly host: string;
    readonly path: string;
    readonly secure: boolean;
};
/** Formats a browser event timestamp for compact display. */
export declare function formatBrowserTimestamp(at: string | null | undefined): string;
/** Explains why the live view stream failed to open on the current platform. */
export declare function liveViewFailure(url: string, why: string | number | undefined, os: string): string;
/** Health tracking state for the embedded live-view stream. */
export interface StreamWatch {
    readonly since: number;
    readonly pictures: boolean;
    readonly open: number;
}
/** Grace period before a stream with zero frames is treated as stalled. */
export declare const firstPictureMs = 12000;
/** Grace period after a stream's socket stops reporting open before treating it as stalled. */
export declare const openGapMs = 8000;
/** Initializes a [`StreamWatch`] at `now`. */
export declare const watchStream: (now: number) => StreamWatch;
/** Updates [`StreamWatch`] with a health report emitted by the live-view script. */
export declare function noteStream(watch: StreamWatch, report: {
    readonly chunks: number;
    readonly open: boolean;
}, now: number): StreamWatch;
/** Returns `true` when the live-view stream failed to render frames or lost its open connection. */
export declare function streamStalled(watch: StreamWatch, now: number): boolean;
/** Parses a JSON stream-health message posted by the injected WebView script. */
export declare function parseStreamReport(data: string): {
    readonly chunks: number;
    readonly open: boolean;
} | null;
/** Extracts a non-empty trimmed `device` string from a live Browser event payload when present. */
export declare function extractBrowserEventDevice(event: ClientLiveEvent): string | undefined;
/** Normalizes text typed into the desktop address bar into an absolute navigation URL. */
export declare function normalizeBrowserGoUrl(input: string): string;
/** Applies a [`BrowserInput`] locally for preview and demo sessions. */
export declare function applyLocalBrowserInput(prev: BrowserInfo, input: BrowserInput, agentDriver: string | null): {
    readonly info: BrowserInfo;
    readonly agentDriver: string | null;
};
/** Reads or creates a stable random device ID persisted inside injected [`HostStorage`]. */
export declare function getOrCreateBrowserDevice(storage: HostStorage): string;
/** Generates a script informing the view-only stream client of the remote virtual screen dimensions. */
export declare function screenSize(width: number, height: number): string;
/** Generates the JavaScript snippet that synthesizes a key press inside the live view WebView. */
export declare function keyScript(key: string, code: string, keyCode: number, mods?: {
    ctrl?: boolean;
    shift?: boolean;
}): string;
/** Generates the JavaScript snippet that types literal characters into the live view WebView. */
export declare const textScript: (text: string) => string;
/** Generates the JavaScript snippet that pastes text into the live view WebView. */
export declare const pasteScript: (text: string) => string;
/** JavaScript snippet resetting pinch zoom inside the live view WebView. */
export declare const resetZoomScript = "globalThis.__opensecondResetZoom && globalThis.__opensecondResetZoom(); true;";
/** Builds the pre-content WebView injection script for view-only or interactive control mode. */
export declare function injected(mode: "control" | "view", screen: {
    width: number;
    height: number;
} | null | undefined): string;
/** Computes backspace count and appended text between two consecutive typing-field values. */
export declare function typedChange(before: string, after: string): {
    readonly backspaces: number;
    readonly text: string;
};
/** Demo browser snapshot shown only when desktop demo mode (`?demo=1`) is enabled. */
export declare const DEMO_BROWSER: BrowserInfo;
/** Demo conversation thread paired with [`DEMO_BROWSER`]. */
export declare const DEMO_BROWSER_THREAD: {
    readonly role: "scout";
    readonly subtitle: "Toronto flight · thread";
    readonly ask: "Book me Seattle → Toronto on Jan 8, aisle seat, under $300.";
    readonly who: "Prices, quotes and research · 9:20 AM";
    readonly reply: "Found a nonstop at 7:05 AM for **$248** and held it. I’m picking an aisle seat now, you can watch on the right.";
    readonly steps: readonly [{
        readonly text: "Search fares, Jan 8";
        readonly state: "done";
    }, {
        readonly text: "Hold the best nonstop";
        readonly state: "done";
    }, {
        readonly text: "Pick seat 14C, aisle";
        readonly state: "now";
    }, {
        readonly text: "Pay with card ending 4421";
        readonly state: "needs";
    }];
    readonly turn: {
        readonly tag: "Your turn · sign-in code";
        readonly title: "The airline sent a 6-digit code to your phone.";
        readonly body: "Take over to type it. Scout waits, then picks up right where you left off.";
    };
    readonly footer: {
        readonly step: "Step 3 of 4 · picking seat 14C, aisle";
        readonly next: "Payment needs you next";
    };
};
/** Taken/free/selected seat rows rendered by the desktop demo booking page (`x` taken, `.` free, `S` selected). */
export declare const DEMO_SEAT_ROWS: readonly (readonly [number, string])[];
/** Default preview snapshot used when running desktop Browser without a live backend. */
export declare const PREVIEW_BROWSER: BrowserInfo;
