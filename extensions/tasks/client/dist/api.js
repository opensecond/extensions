function buildGetOptions(query, signal) {
    let cleanQuery;
    if (query) {
        for (const [key, value] of Object.entries(query)) {
            if (value !== undefined) {
                if (!cleanQuery) {
                    cleanQuery = {};
                }
                cleanQuery[key] = value;
            }
        }
    }
    if (!cleanQuery && !signal) {
        return undefined;
    }
    return {
        ...(cleanQuery ? { query: cleanQuery } : {}),
        ...(signal ? { signal } : {}),
    };
}
/** Creates a typed, zero-I/O Tasks API client backed by the host-injected HTTP port. */
export function createTasksClient(http) {
    return {
        getSummary(signal) {
            return signal
                ? http.get("/api/plugins/tasks/summary", { signal })
                : http.get("/api/plugins/tasks/summary");
        },
        listTasks(query, signal) {
            const options = buildGetOptions(query ? { ...query } : undefined, signal);
            return options ? http.get("/api/tasks", options) : http.get("/api/tasks");
        },
        getTask(taskId, signal) {
            const path = `/api/tasks/${encodeURIComponent(String(taskId))}`;
            return signal ? http.get(path, { signal }) : http.get(path);
        },
        createTask(request) {
            return http.post("/api/tasks", request);
        },
        updateTask(taskId, request) {
            const path = `/api/tasks/${encodeURIComponent(String(taskId))}`;
            return http.patch(path, request);
        },
        listGoals(signal) {
            return signal ? http.get("/api/goals/compass", { signal }) : http.get("/api/goals/compass");
        },
        listIssuesBoard(signal) {
            return signal ? http.get("/api/issues/board", { signal }) : http.get("/api/issues/board");
        },
        actOnProposal(roomId, proposalId, action, body) {
            const room = encodeURIComponent(String(roomId));
            const proposal = encodeURIComponent(String(proposalId));
            const act = encodeURIComponent(action);
            return http.post(`/api/rooms/${room}/proposals/${proposal}/${act}`, body ?? {});
        },
    };
}
