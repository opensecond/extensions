import type { Goal, GoalCompass, GoalLinkWrite, GoalLinks, GoalPatch, SnoozeNudge } from "@opensecond/api-types";
import type { TasksHttpClient } from "./http.js";

/** Structural HTTP surface required by Goals Compass and goal-link client helpers. */
export type GoalsHttp = Pick<TasksHttpClient, "get" | "post" | "put" | "patch" | "delete">;

/** Route for reading the Goals Compass (`GET /api/goals/compass`). */
export const GOALS_COMPASS_PATH = "/api/goals/compass";

/** Path helper for `PATCH /api/goals/{id}`. */
export function goalPath(id: number): string {
  return `/api/goals/${encodeURIComponent(String(id))}`;
}

/** Path helper for `GET` / `PUT` / `POST` / `DELETE /api/goals/{id}/links`. */
export function goalLinksPath(id: number): string {
  return `${goalPath(id)}/links`;
}

/** Path helper for `POST /api/goals/{id}/nudge/snooze`. */
export function goalNudgeSnoozePath(id: number): string {
  return `${goalPath(id)}/nudge/snooze`;
}

/** Creates a typed client facade bound to `http` covering Goals Compass, links, and drift-nudge snooze endpoints. */
export function createGoalsAndProjectsEndpoints(http: GoalsHttp) {
  return {
    /** GET /api/goals/compass: reads the ranked Goals Compass with links, momentum, and drift nudges. */
    getGoalsCompass: (signal?: AbortSignal): Promise<GoalCompass> =>
      signal !== undefined ? http.get<GoalCompass>(GOALS_COMPASS_PATH, { signal }) : http.get<GoalCompass>(GOALS_COMPASS_PATH),
    /** PATCH /api/goals/{id}: updates a goal's title, rank, deadline, or snooze. */
    patchGoal: (id: number, patch: GoalPatch): Promise<Goal> => http.patch<Goal>(goalPath(id), patch),
    /** GET /api/goals/{id}/links: reads a goal's linked Spaces, Channels, and task subtrees. */
    getGoalLinks: (id: number, signal?: AbortSignal): Promise<GoalLinks> =>
      signal !== undefined ? http.get<GoalLinks>(goalLinksPath(id), { signal }) : http.get<GoalLinks>(goalLinksPath(id)),
    /** PUT /api/goals/{id}/links: replaces all links for a goal. */
    putGoalLinks: (id: number, links: GoalLinkWrite[]): Promise<GoalLinks> => http.put<GoalLinks>(goalLinksPath(id), { links }),
    /** POST /api/goals/{id}/links: adds a link to a goal. */
    addGoalLink: (id: number, link: GoalLinkWrite): Promise<GoalLinks> => http.post<GoalLinks>(goalLinksPath(id), link),
    /** DELETE /api/goals/{id}/links: removes a goal link identified via query parameters. */
    deleteGoalLink: (id: number, link: GoalLinkWrite): Promise<GoalLinks> =>
      http.delete<GoalLinks>(goalLinksPath(id), { query: { targetKind: link.targetKind, targetId: link.targetId } }),
    /** POST /api/goals/{id}/nudge/snooze: snoozes a goal's drift nudges. */
    snoozeGoalNudge: (id: number, body?: SnoozeNudge): Promise<Goal> => http.post<Goal>(goalNudgeSnoozePath(id), body ?? {}),
  };
}

/** Alias for [`createGoalsAndProjectsEndpoints`]. */
export const createGoalsClient = createGoalsAndProjectsEndpoints;

/** Typed Goals & Projects endpoints client returned by [`createGoalsAndProjectsEndpoints`]. */
export type GoalsAndProjectsEndpoints = ReturnType<typeof createGoalsAndProjectsEndpoints>;

/** Typed Goals client alias returned by [`createGoalsClient`]. */
export type GoalsClient = GoalsAndProjectsEndpoints;
