import { type ClientActivationEvent, type ClientPluginManifest, type ClientRouteDecl } from "@opensecond/client-kernel";
/** Canonical identifier for the Job Queue extension. */
export declare const JOBQ_PLUGIN_ID = "jobq";
/** Canonical route identifiers owned by the Job Queue extension. */
export declare const JOBQ_ROUTE_IDS: {
    readonly board: "jobq.board";
};
/** Union of canonical Job Queue route identifiers. */
export type JobqRouteId = (typeof JOBQ_ROUTE_IDS)[keyof typeof JOBQ_ROUTE_IDS];
/** Canonical route identifier for the Job Queue live board (`"jobq.board"`). */
export declare const JOBQ_BOARD_ROUTE_ID: "jobq.board";
/** Manifest route and deep-link alias declarations for Desktop and Mobile. */
export declare const JOBQ_ROUTES: readonly (ClientRouteDecl & {
    readonly aliases: readonly string[];
})[];
/** Default lazy activation events for the Job Queue extension. */
export declare const JOBQ_ACTIVATION_EVENTS: readonly ClientActivationEvent[];
/** Creates and validates a Job Queue extension manifest, merging optional overrides cleanly. */
export declare function createJobqManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest;
/** Creates the canonical Desktop manifest for `@opensecond/ext-jobq`. */
export declare function createJobqDesktopManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest;
/** Creates the canonical Mobile manifest for `@opensecond/ext-jobq`. */
export declare function createJobqMobileManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest;
