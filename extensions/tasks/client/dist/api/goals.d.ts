import type { Goal, GoalCompass, GoalLinkWrite, GoalLinks, GoalPatch, SnoozeNudge } from "@opensecond/api-types";
import type { TasksHttpClient } from "./http.js";
/** Structural HTTP surface required by Goals Compass and goal-link client helpers. */
export type GoalsHttp = Pick<TasksHttpClient, "get" | "post" | "put" | "patch" | "delete">;
/** Route for reading the Goals Compass (`GET /api/goals/compass`). */
export declare const GOALS_COMPASS_PATH = "/api/goals/compass";
/** Path helper for `PATCH /api/goals/{id}`. */
export declare function goalPath(id: number): string;
/** Path helper for `GET` / `PUT` / `POST` / `DELETE /api/goals/{id}/links`. */
export declare function goalLinksPath(id: number): string;
/** Path helper for `POST /api/goals/{id}/nudge/snooze`. */
export declare function goalNudgeSnoozePath(id: number): string;
/** Creates a typed client facade bound to `http` covering Goals Compass, links, and drift-nudge snooze endpoints. */
export declare function createGoalsAndProjectsEndpoints(http: GoalsHttp): {
    /** GET /api/goals/compass: reads the ranked Goals Compass with links, momentum, and drift nudges. */
    getGoalsCompass: (signal?: AbortSignal) => Promise<GoalCompass>;
    /** PATCH /api/goals/{id}: updates a goal's title, rank, deadline, or snooze. */
    patchGoal: (id: number, patch: GoalPatch) => Promise<Goal>;
    /** GET /api/goals/{id}/links: reads a goal's linked Spaces, Channels, and task subtrees. */
    getGoalLinks: (id: number, signal?: AbortSignal) => Promise<GoalLinks>;
    /** PUT /api/goals/{id}/links: replaces all links for a goal. */
    putGoalLinks: (id: number, links: GoalLinkWrite[]) => Promise<GoalLinks>;
    /** POST /api/goals/{id}/links: adds a link to a goal. */
    addGoalLink: (id: number, link: GoalLinkWrite) => Promise<GoalLinks>;
    /** DELETE /api/goals/{id}/links: removes a goal link identified via query parameters. */
    deleteGoalLink: (id: number, link: GoalLinkWrite) => Promise<GoalLinks>;
    /** POST /api/goals/{id}/nudge/snooze: snoozes a goal's drift nudges. */
    snoozeGoalNudge: (id: number, body?: SnoozeNudge) => Promise<Goal>;
};
/** Alias for [`createGoalsAndProjectsEndpoints`]. */
export declare const createGoalsClient: typeof createGoalsAndProjectsEndpoints;
/** Typed Goals & Projects endpoints client returned by [`createGoalsAndProjectsEndpoints`]. */
export type GoalsAndProjectsEndpoints = ReturnType<typeof createGoalsAndProjectsEndpoints>;
/** Typed Goals client alias returned by [`createGoalsClient`]. */
export type GoalsClient = GoalsAndProjectsEndpoints;
