/**
 * Creates a typed, zero-I/O Routines & Scheduled API client backed by the host-injected HTTP port.
 *
 * The backend `routines` plugin currently exposes `set_routines` as an MCP tool rather than
 * `/api/plugins/routines/*` HTTP routes; live routine, watch, check-in, and timer projections are
 * served from `GET /api/scheduled`, and watch/check-in cancellations go through `POST /api/settings`.
 */
export function createRoutinesClient(http) {
    return {
        getScheduled(signal) {
            return signal ? http.get("/api/scheduled", { signal }) : http.get("/api/scheduled");
        },
        stopWatch(watchId) {
            const body = { stopWatch: watchId };
            return http.post("/api/settings", body);
        },
        cancelCheckin(at) {
            const body = { cancelCheckin: at };
            return http.post("/api/settings", body);
        },
    };
}
