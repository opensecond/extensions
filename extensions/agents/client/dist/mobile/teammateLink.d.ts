/** Default custom URI scheme for shared teammate app links. */
export declare const TEAMMATE_LINK_SCHEME = "opensecond://";
/** The path an app link to a shared teammate opens (`opensecond://import/teammate/<slug>`). */
export declare const TEAMMATE_IMPORT_PATH = "import/teammate/:slug";
/** A clean slug, or null: case and the space around it don't matter, anything else does. */
export declare function teammateSlug(raw: string | null | undefined): string | null;
/**
 * The teammate a link or a pasted line shares: `opensecond://import/teammate/<slug>` as a link opens it, and
 * `opensecond:teammate/<slug>` as people paste it; null for anything else (another link, a slug alone, a bad slug).
 */
export declare function teammateImportSlug(text: string | null | undefined, linkScheme?: string): string | null;
/** The app link to share a teammate by. */
export declare const teammateLinkFor: (slug: string, linkScheme?: string) => string;
