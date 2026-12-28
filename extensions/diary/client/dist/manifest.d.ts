import { type ClientPluginManifest } from "@opensecond/client-kernel";
/** Canonical identifier for the Diary client extension. */
export declare const DIARY_PLUGIN_ID = "diary";
/** Canonical route identifier for the Diary screen. */
export declare const DIARY_ROUTE_ID = "Diary";
/** Canonical route identifier for the Quick Note capture screen. */
export declare const QUICK_NOTE_ROUTE_ID = "QuickNote";
/** Creates and validates a Diary extension manifest, merging optional host-specific overrides cleanly. */
export declare function createDiaryManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest;
