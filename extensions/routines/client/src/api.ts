import type { ScheduledPage, SettingsReply, SettingsRequest } from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel";

/**
 * Creates a typed, zero-I/O Routines & Scheduled API client backed by the host-injected HTTP port.
 *
 * The backend `routines` plugin currently exposes `set_routines` as an MCP tool rather than
 * `/api/plugins/routines/*` HTTP routes; live routine, watch, check-in, and timer projections are
 * served from `GET /api/scheduled`, and watch/check-in cancellations go through `POST /api/settings`.
 */
export function createRoutinesClient(http: HostHttpClient) {
  return {
    getScheduled(signal?: AbortSignal): Promise<ScheduledPage> {
      return signal ? http.get<ScheduledPage>("/api/scheduled", { signal }) : http.get<ScheduledPage>("/api/scheduled");
    },
    stopWatch(watchId: number): Promise<SettingsReply> {
      const body: SettingsRequest = { stopWatch: watchId };
      return http.post<SettingsReply>("/api/settings", body);
    },
    cancelCheckin(at: string): Promise<SettingsReply> {
      const body: SettingsRequest = { cancelCheckin: at };
      return http.post<SettingsReply>("/api/settings", body);
    },
  };
}

/** Typed Routines & Scheduled API client returned by [`createRoutinesClient`]. */
export type RoutinesClient = ReturnType<typeof createRoutinesClient>;
