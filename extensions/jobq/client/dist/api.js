/** Canonical server API endpoints owned by the Job Queue extension. */
export const JOBQ_API_PATHS = {
    state: "/api/plugins/jobq/state",
    events: "/api/plugins/jobq/events",
    jobs: "/api/plugins/jobq/jobs",
    job: (id) => `/api/plugins/jobq/jobs/${encodeURIComponent(id)}`,
    cancel: (id) => `/api/plugins/jobq/jobs/${encodeURIComponent(id)}/cancel`,
    priority: (id) => `/api/plugins/jobq/jobs/${encodeURIComponent(id)}/priority`,
    log: (id) => `/api/plugins/jobq/jobs/${encodeURIComponent(id)}/log`,
    artifacts: (id) => `/api/plugins/jobq/jobs/${encodeURIComponent(id)}/artifacts`,
    machine: (name) => `/api/plugins/jobq/machines/${encodeURIComponent(name)}`,
    lane: (lane) => `/api/plugins/jobq/lanes/${encodeURIComponent(lane)}`,
};
/** Creates a framework-neutral Job Queue API client. */
export function createJobqClient(http) {
    return {
        getState(refresh, signal) {
            const hasQuery = refresh === true;
            if (!hasQuery && !signal) {
                return http.get(JOBQ_API_PATHS.state);
            }
            return http.get(JOBQ_API_PATHS.state, {
                ...(hasQuery ? { query: { refresh: "1" } } : {}),
                ...(signal ? { signal } : {}),
            });
        },
        submitJob(request) {
            return http.post(JOBQ_API_PATHS.jobs, request);
        },
        getJob(id, signal) {
            return signal ? http.get(JOBQ_API_PATHS.job(id), { signal }) : http.get(JOBQ_API_PATHS.job(id));
        },
        cancelJob(id) {
            return http.post(JOBQ_API_PATHS.cancel(id), {});
        },
        setPriority(id, priority) {
            return http.post(JOBQ_API_PATHS.priority(id), { priority });
        },
        getLog(id, signal) {
            return signal ? http.get(JOBQ_API_PATHS.log(id), { signal }) : http.get(JOBQ_API_PATHS.log(id));
        },
        patchMachine(name, patch) {
            return http.patch(JOBQ_API_PATHS.machine(name), patch);
        },
        patchLane(lane, paused) {
            return http.patch(JOBQ_API_PATHS.lane(lane), { paused });
        },
    };
}
