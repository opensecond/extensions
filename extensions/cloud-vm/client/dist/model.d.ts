import type { CloudVmSnapshot, CloudVmState, ScreenControlState, ScreenSignalRequest, SignedViewerTokenDto } from "@opensecond/api-types";
/** Semantic display tone for Cloud VM and screen control badges. */
export type CloudVmStatusTone = "done" | "warning" | "muted" | "danger";
/** Label and semantic tone pair for displaying Cloud VM or screen control state. */
export interface CloudVmStatusDisplay {
    readonly label: string;
    readonly tone: CloudVmStatusTone;
}
/** Formats a Cloud VM lifecycle state into a short human-readable badge descriptor. */
export declare function formatCloudVmStatus(state: CloudVmState): CloudVmStatusDisplay;
/** Returns `true` when a VM in `state` can accept a wake request. */
export declare function canWakeCloudVm(state: CloudVmState): boolean;
/** Returns `true` when a VM in `state` can accept a sleep/hibernate request. */
export declare function canSleepCloudVm(state: CloudVmState): boolean;
/** Returns `true` when the VM is currently awake (`running` or `display_asleep`). */
export declare function isCloudVmAwake(state: CloudVmState): boolean;
/** Returns `true` when the VM is in an intermediate lifecycle transition state. */
export declare function isCloudVmTransitioning(state: CloudVmState): boolean;
/** Formats a Live Screen control state into a short human-readable badge descriptor. */
export declare function formatScreenControlBadge(state: ScreenControlState): CloudVmStatusDisplay;
/** Aggregates lifecycle and viewer counts across a list of Cloud VM snapshots. */
export declare function summarizeCloudVmCounts(vms: readonly Pick<CloudVmSnapshot, "state" | "isBilledCompute" | "activeViewers">[]): {
    readonly total: number;
    readonly running: number;
    readonly idle: number;
    readonly sleeping: number;
    readonly waking: number;
    readonly stopped: number;
    readonly billed: number;
    readonly activeViewers: number;
};
/** Formats a compact one-line summary of Cloud VM states. */
export declare function formatCloudVmSummary(vms: readonly Pick<CloudVmSnapshot, "state">[]): string;
/** Fallback WebRTC SDP offer emitted when a desktop browser has no `RTCPeerConnection`. */
export declare const CLOUD_VM_FALLBACK_OFFER_SDP = "v=0\r\no=- 1 1 IN IP4 127.0.0.1\r\ns=opensecond-viewer\r\nt=0 0\r\n";
/** Fallback WebRTC SDP offer emitted by mobile clients during Selkies signaling. */
export declare const MOBILE_FALLBACK_OFFER_SDP = "v=0\r\no=- 1 1 IN IP4 127.0.0.1\r\ns=opensecond-mobile\r\nt=0 0\r\n";
/** Builds a signed Selkies WebRTC SDP offer signaling envelope for a viewer session. */
export declare function buildSelkiesOfferSignal(viewerId: string, viewerToken: SignedViewerTokenDto, seq: number, sdp?: string): ScreenSignalRequest;
