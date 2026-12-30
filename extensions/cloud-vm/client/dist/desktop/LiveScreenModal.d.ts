import type { CloudVmSnapshot } from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel";
import type { LiveScreenTransportCallbacks } from "../api.js";
export interface LiveScreenModalProps extends LiveScreenTransportCallbacks {
    open: boolean;
    vm: CloudVmSnapshot | null;
    /** @deprecated Ignored; pass {@link LiveScreenTransportCallbacks} (e.g. from `@opensecond/ext-screen`). */
    http?: HostHttpClient | null;
    onOpenChange: (open: boolean) => void;
}
/** Pure React DOM modal for encrypted Selkies WebRTC Live Screen viewing and control arbitration. */
export declare function LiveScreenModal({ open, vm, http, onOpenChange, createScreenSession, sendScreenSignal, takeoverScreenSession, handbackScreenSession, closeScreenSession, }: LiveScreenModalProps): import("react").JSX.Element | null;
