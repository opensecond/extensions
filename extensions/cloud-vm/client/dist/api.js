/** Creates a typed, zero-I/O Cloud VM API client backed by the host-injected HTTP port. */
export function createCloudVmClient(http) {
    return {
        list(signal) {
            return signal ? http.get("/api/cloud/vms", { signal }) : http.get("/api/cloud/vms");
        },
        wake(id, request = {}) {
            return http.post(`/api/cloud/vms/${encodeURIComponent(id)}/wake`, request);
        },
        sleep(id, request = {}) {
            return http.post(`/api/cloud/vms/${encodeURIComponent(id)}/sleep`, request);
        },
    };
}
