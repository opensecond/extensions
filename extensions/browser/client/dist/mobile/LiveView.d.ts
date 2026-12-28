import { type RefObject } from "react";
import type { BrowserSession } from "@opensecond/api-types";
import type { BrowserMobileUiKit, WebViewHandle } from "./BrowserBar.js";
/**
 * Embedded live browser stream wrapper delegating rendering to `uiKit.WebView`, with automatic stall recovery and
 * clear error states instead of a blank viewport.
 */
export declare function LiveView({ uiKit, session, failed, onRetry, ref, nowFn, }: {
    readonly uiKit: BrowserMobileUiKit;
    readonly session: BrowserSession | undefined;
    readonly failed: boolean;
    readonly onRetry: () => void;
    readonly ref: RefObject<WebViewHandle | null>;
    readonly nowFn?: () => number;
}): import("react").JSX.Element;
