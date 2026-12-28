/** Creates a typed, zero-I/O Diary API client backed by the host-injected HTTP port. */
export function createDiaryClient(http) {
    return {
        list(signal) {
            return signal ? http.get("/api/notes", { signal }) : http.get("/api/notes");
        },
        save(note) {
            return http.post("/api/notes", note);
        },
    };
}
