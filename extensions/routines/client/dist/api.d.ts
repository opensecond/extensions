import type { ScheduledPage, SettingsReply } from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel";
/**
 * Creates a typed, zero-I/O Routines & Scheduled API client backed by the host-injected HTTP port.
 *
 * The backend `routines` plugin currently exposes `set_routines` as an MCP tool rather than
 * `/api/plugins/routines/*` HTTP routes; live routine, watch, check-in, and timer projections are
 * served from `GET /api/scheduled`, and watch/check-in cancellations go through `POST /api/settings`.
 */
export declare function createRoutinesClient(http: HostHttpClient): {
    getScheduled(signal?: AbortSignal): Promise<ScheduledPage>;
    stopWatch(watchId: number): Promise<SettingsReply>;
    cancelCheckin(at: string): Promise<SettingsReply>;
};
/** Typed Routines & Scheduled API client returned by [`createRoutinesClient`]. */
export type RoutinesClient = ReturnType<typeof createRoutinesClient>;
