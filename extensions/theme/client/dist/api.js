/** Creates a typed, zero-I/O Theme API client backed by the host-injected HTTP port (`GET`/`POST /api/theme`). */
export function createThemeClient(http) {
    return {
        getTheme(signal) {
            return signal ? http.get("/api/theme", { signal }) : http.get("/api/theme");
        },
        setTheme(change) {
            return http.post("/api/theme", change);
        },
        previewTheme(change) {
            return http.post("/api/theme", { ...change, preview: true });
        },
    };
}
