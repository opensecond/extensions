import { type ClientPluginManifest } from "@opensecond/client-kernel";
/** Canonical plugin identifier for the Focus extension. */
export declare const FOCUS_PLUGIN_ID = "focus";
/** Non-UI contribution point exposing a room-scoped Focus state store to host work strips. */
export declare const FOCUS_WORK_STRIP_CONTRIBUTION_POINT = "work_strip.room_focus";
/** Canonical route identifier for the Focus screen/panel. */
export declare const FOCUS_ROUTE_ID = "Focus";
/** Builds and validates a [`ClientPluginManifest`] for the Focus extension, merging shell-specific overrides cleanly. */
export declare function createFocusManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest;
