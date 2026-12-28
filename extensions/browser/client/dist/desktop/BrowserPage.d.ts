import type { BrowserInfo } from "@opensecond/api-types";
import { type HostHttpClient, type HostStorage, type HostUiBridge } from "@opensecond/client-kernel";
/** Minimal room descriptor for routing desktop Browser thread replies. */
export interface BrowserRoomSummary {
    readonly id: string | number;
    readonly name: string;
}
/** Props accepted by the colocated desktop [`BrowserPage`] view. */
export interface BrowserPageProps {
    readonly browser?: BrowserInfo | null;
    readonly http?: HostHttpClient;
    readonly storage?: HostStorage;
    readonly ui?: HostUiBridge;
    readonly preview?: boolean;
    readonly demo?: boolean;
    readonly rooms?: readonly BrowserRoomSummary[];
    readonly onSendReply?: (text: string, driverName: string | null) => Promise<boolean>;
    readonly onUploadFile?: (file: File) => Promise<BrowserInfo | void>;
    readonly fetchFrame?: (signal?: AbortSignal) => Promise<Blob | null>;
    readonly onBrowserChange?: (info: BrowserInfo) => void;
    readonly framePollMs?: number;
}
/**
 * Desktop Live Browser page: thread/context rail on the left and live viewport card on the right with Take over / Give
 * back, `⌘Esc`, frame polling, tabs, URL bar, file upload forwarding, preview input forwarding, and `?demo=1` booking view.
 */
export declare function BrowserPage({ browser, http, storage, ui, preview, demo: demoProp, onSendReply, onUploadFile, fetchFrame, onBrowserChange, framePollMs, }: BrowserPageProps): import("react").JSX.Element;
