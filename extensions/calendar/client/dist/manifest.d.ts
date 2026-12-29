import { type ClientPluginManifest } from "@opensecond/client-kernel";
/** Canonical identifier for the Calendar client extension. */
export declare const CALENDAR_PLUGIN_ID = "calendar";
/** Canonical route identifier for the Calendar view. */
export declare const CALENDAR_ROUTE_ID = "calendar";
/** Creates and validates a Calendar extension manifest, merging optional host-specific overrides cleanly. */
export declare function createCalendarManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest;
