/** Builds the cache-busted relative path for the latest browser frame JPEG. */
export function browserFramePath(t) {
    return `/api/browser/frame.jpg?t=${encodeURIComponent(String(t))}`;
}
/** Creates a typed, zero-I/O Browser API client backed by the host-injected HTTP port. */
export function createBrowserClient(http) {
    return {
        session(device, signal) {
            return http.get("/api/browser/session", signal ? { query: { device }, signal } : { query: { device } });
        },
        input(input) {
            return http.post("/api/browser/input", input);
        },
        framePath(t) {
            return browserFramePath(t);
        },
    };
}
