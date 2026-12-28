import type { HostHttpClient, HostNavigation } from "@opensecond/client-kernel";
import { type LiveScreenTransportCallbacks } from "../api.js";
import type { CloudVmMobileUiKit } from "./types.js";
export interface LiveScreenScreenProps extends LiveScreenTransportCallbacks {
    vmId: string;
    hostname?: string;
    http?: HostHttpClient | null;
    navigation?: Pick<HostNavigation, "goBack">;
    ui: CloudVmMobileUiKit;
    onDisconnect?: () => void;
    onError?: (context: string, error: unknown) => void;
}
/** Platform-neutral Mobile Live Screen viewer rendered through injected native UI kit primitives. */
export declare function LiveScreenScreen({ vmId, hostname, http, navigation, ui, createScreenSession, sendScreenSignal, takeoverScreenSession, handbackScreenSession, closeScreenSession, onDisconnect, onError, }: LiveScreenScreenProps): import("react").JSX.Element;
