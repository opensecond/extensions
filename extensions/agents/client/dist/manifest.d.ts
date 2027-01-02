import { type ClientActivationEvent, type ClientPluginManifest, type ClientRouteDecl, type ClientUiSlotDecl } from "@opensecond/client-kernel";
/** Canonical identifier for the Agents client extension. */
export declare const AGENTS_PLUGIN_ID = "agents";
/** Canonical route identifier for the Desktop Teammates page (`"agents.teammates"`). */
export declare const TEAMMATES_PAGE_ROUTE_ID = "agents.teammates";
/** Canonical route identifiers for Desktop surfaces owned by the Agents extension. */
export declare const AGENTS_DESKTOP_ROUTE_IDS: {
    readonly teammates: "agents.teammates";
};
/** Union of canonical Desktop route identifiers owned by the Agents extension. */
export type AgentsDesktopRouteId = (typeof AGENTS_DESKTOP_ROUTE_IDS)[keyof typeof AGENTS_DESKTOP_ROUTE_IDS];
/** Manifest route and deep-link alias declarations for all Agents Desktop screens. */
export declare const AGENTS_DESKTOP_ROUTES: readonly (ClientRouteDecl & {
    readonly aliases: readonly string[];
})[];
/** Canonical Desktop UI slot declarations for the Agents extension. */
export declare const AGENTS_DESKTOP_UI_SLOTS: readonly ClientUiSlotDecl[];
/** Canonical lazy activation events for the Agents Desktop extension. */
export declare const AGENTS_DESKTOP_ACTIVATION_EVENTS: readonly ClientActivationEvent[];
/** Canonical route identifiers for Mobile screens owned by the Agents extension. */
export declare const AGENTS_MOBILE_ROUTE_IDS: {
    readonly agents: "Agents";
    readonly agentDetail: "AgentDetail";
    readonly agentInfo: "AgentInfo";
    readonly agentThinking: "AgentThinking";
    readonly importTeammate: "ImportTeammate";
};
/** Union of canonical Mobile route identifiers owned by the Agents extension. */
export type AgentsMobileRouteId = (typeof AGENTS_MOBILE_ROUTE_IDS)[keyof typeof AGENTS_MOBILE_ROUTE_IDS];
/** Manifest route and deep-link alias declarations for all Agents Mobile screens. */
export declare const AGENTS_MOBILE_ROUTES: readonly (ClientRouteDecl & {
    readonly aliases?: readonly string[];
})[];
/** Canonical Mobile UI slot declarations for the Agents extension. */
export declare const AGENTS_MOBILE_UI_SLOTS: readonly ClientUiSlotDecl[];
/** Canonical lazy activation events for the Agents Mobile extension. */
export declare const AGENTS_MOBILE_ACTIVATION_EVENTS: readonly ClientActivationEvent[];
/** Creates and validates an Agents extension manifest, merging optional host-specific overrides cleanly. */
export declare function createAgentsManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest;
/**
 * Creates the canonical Desktop manifest for `@opensecond/ext-agents`.
 * Defaults to `serverManaged: true` and `defaultEnabled: false` (OFF on fresh Minimal Core installs).
 */
export declare function createAgentsDesktopManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest;
/**
 * Creates the canonical Mobile manifest for `@opensecond/ext-agents`.
 * Defaults to `serverManaged: true` and `defaultEnabled: false` (OFF on fresh Minimal Core installs).
 */
export declare function createAgentsMobileManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest;
