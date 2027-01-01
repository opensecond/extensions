/** Route for reading the Goals Compass (`GET /api/goals/compass`). */
export const GOALS_COMPASS_PATH = "/api/goals/compass";
/** Path helper for `PATCH /api/goals/{id}`. */
export function goalPath(id) {
    return `/api/goals/${encodeURIComponent(String(id))}`;
}
/** Path helper for `GET` / `PUT` / `POST` / `DELETE /api/goals/{id}/links`. */
export function goalLinksPath(id) {
    return `${goalPath(id)}/links`;
}
/** Path helper for `POST /api/goals/{id}/nudge/snooze`. */
export function goalNudgeSnoozePath(id) {
    return `${goalPath(id)}/nudge/snooze`;
}
/** Creates a typed client facade bound to `http` covering Goals Compass, links, and drift-nudge snooze endpoints. */
export function createGoalsAndProjectsEndpoints(http) {
    return {
        /** GET /api/goals/compass: reads the ranked Goals Compass with links, momentum, and drift nudges. */
        getGoalsCompass: (signal) => signal !== undefined ? http.get(GOALS_COMPASS_PATH, { signal }) : http.get(GOALS_COMPASS_PATH),
        /** PATCH /api/goals/{id}: updates a goal's title, rank, deadline, or snooze. */
        patchGoal: (id, patch) => http.patch(goalPath(id), patch),
        /** GET /api/goals/{id}/links: reads a goal's linked Spaces, Channels, and task subtrees. */
        getGoalLinks: (id, signal) => signal !== undefined ? http.get(goalLinksPath(id), { signal }) : http.get(goalLinksPath(id)),
        /** PUT /api/goals/{id}/links: replaces all links for a goal. */
        putGoalLinks: (id, links) => http.put(goalLinksPath(id), { links }),
        /** POST /api/goals/{id}/links: adds a link to a goal. */
        addGoalLink: (id, link) => http.post(goalLinksPath(id), link),
        /** DELETE /api/goals/{id}/links: removes a goal link identified via query parameters. */
        deleteGoalLink: (id, link) => http.delete(goalLinksPath(id), { query: { targetKind: link.targetKind, targetId: link.targetId } }),
        /** POST /api/goals/{id}/nudge/snooze: snoozes a goal's drift nudges. */
        snoozeGoalNudge: (id, body) => http.post(goalNudgeSnoozePath(id), body ?? {}),
    };
}
/** Alias for [`createGoalsAndProjectsEndpoints`]. */
export const createGoalsClient = createGoalsAndProjectsEndpoints;
