import { type ClientActivationEvent, type ClientPluginManifest, type ClientRouteDecl } from "@opensecond/client-kernel";
/** Canonical identifier for the Diary client extension. */
export declare const DIARY_PLUGIN_ID = "diary";
/** Canonical route identifier for the Mobile Diary screen. */
export declare const DIARY_ROUTE_ID = "Diary";
/** Canonical route identifier for the Mobile Quick Note capture screen. */
export declare const QUICK_NOTE_ROUTE_ID = "QuickNote";
/** Canonical route identifiers for Desktop surfaces owned by the Diary extension. */
export declare const DIARY_DESKTOP_ROUTE_IDS: {
    readonly page: "diary.page";
    readonly quickNote: "diary.quick_note";
};
/** Union of canonical Desktop route identifiers owned by the Diary extension. */
export type DiaryDesktopRouteId = (typeof DIARY_DESKTOP_ROUTE_IDS)[keyof typeof DIARY_DESKTOP_ROUTE_IDS];
/** Canonical route identifier for the Desktop Diary page (`"diary.page"`). */
export declare const DIARY_PAGE_ROUTE_ID: "diary.page";
/** Canonical route identifier for the Desktop Quick Note page (`"diary.quick_note"`). */
export declare const DIARY_QUICK_NOTE_ROUTE_ID: "diary.quick_note";
/** Manifest route and deep-link alias declarations for all Diary Desktop screens. */
export declare const DIARY_DESKTOP_ROUTES: readonly (ClientRouteDecl & {
    readonly aliases: readonly string[];
})[];
/** Default lazy activation events for the Diary Desktop extension. */
export declare const DIARY_DESKTOP_ACTIVATION_EVENTS: readonly ClientActivationEvent[];
/** Creates and validates a Diary extension manifest, merging optional host-specific overrides cleanly. */
export declare function createDiaryManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest;
/** Creates the canonical Desktop manifest for `@opensecond/ext-diary` with route and deep-link alias declarations. */
export declare function createDiaryDesktopManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest;
