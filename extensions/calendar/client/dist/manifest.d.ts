import { type ClientActivationEvent, type ClientPluginManifest, type ClientRouteDecl } from "@opensecond/client-kernel";
/** Canonical identifier for the Calendar client extension. */
export declare const CALENDAR_PLUGIN_ID = "calendar";
/** Legacy route identifier for the Calendar view. */
export declare const CALENDAR_ROUTE_ID = "calendar";
/** Canonical route identifiers for Desktop surfaces owned by the Calendar extension. */
export declare const CALENDAR_DESKTOP_ROUTE_IDS: {
    readonly page: "calendar.page";
};
/** Union of canonical Desktop route identifiers owned by the Calendar extension. */
export type CalendarDesktopRouteId = (typeof CALENDAR_DESKTOP_ROUTE_IDS)[keyof typeof CALENDAR_DESKTOP_ROUTE_IDS];
/** Canonical route identifier for the Desktop Calendar page (`"calendar.page"`). */
export declare const CALENDAR_PAGE_ROUTE_ID: "calendar.page";
/** Manifest route and deep-link alias declarations for all Calendar Desktop screens. */
export declare const CALENDAR_DESKTOP_ROUTES: readonly (ClientRouteDecl & {
    readonly aliases: readonly string[];
})[];
/** Default lazy activation events for the Calendar Desktop extension. */
export declare const CALENDAR_DESKTOP_ACTIVATION_EVENTS: readonly ClientActivationEvent[];
/** Creates and validates a Calendar extension manifest, merging optional host-specific overrides cleanly. */
export declare function createCalendarManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest;
/** Creates the canonical Desktop manifest for `@opensecond/ext-calendar` with route and deep-link alias declarations. */
export declare function createCalendarDesktopManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest;
