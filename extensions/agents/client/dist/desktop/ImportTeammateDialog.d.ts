import { type TeammateRole } from "./cast.js";
import { type AgentsDesktopHost, type AgentsDesktopUiKit } from "./types.js";
/** A teammate's name in an import link or code: lowercase words joined by single hyphens. */
export declare const TEAMMATE_SLUG_RE: RegExp;
/** The import code someone pastes, as text: `opensecond:teammate/<slug>`. */
export declare function teammateImportCode(slug: string): string;
/** The link that opens the Import teammate window: `opensecond://import/teammate/<slug>`. */
export declare function teammateImportLink(slug: string): string;
/**
 * Reads a teammate from what someone pasted or opened: an import code (`opensecond:teammate/<slug>`), an import link
 * (`opensecond://import/teammate/<slug>`), or, when `allowBareSlug` is set, the bare name (`product-friend`).
 */
export declare function parseTeammateImport(text: string, options?: {
    allowBareSlug?: boolean;
}): string | null;
/** A teammate's name from its slug, until the server says otherwise: `product-friend` -> "Product Friend". */
export declare function teammateNameFromSlug(slug: string): string;
/** Which of the cast a teammate is drawn as: the same one for the same name, every time. */
export declare function teammateRoleFor(slug: string): TeammateRole;
export type ImportProblem = "offline" | "outdated" | "unknown" | "failed";
/**
 * What went wrong, in words someone can act on. No server (or a dropped one) is "offline"; a server without the
 * teammates route (404/405/501 without an error code) is "outdated"; a 404 with a code means it doesn't know this teammate.
 */
export declare function describeImportProblem(err: unknown, name: string): {
    kind: ImportProblem;
    message: string;
};
export interface ImportTeammateDialogProps {
    open: boolean;
    initialCode?: string;
    reachable?: boolean;
    onClose: () => void;
    host?: AgentsDesktopHost;
    ui?: Partial<AgentsDesktopUiKit>;
}
/**
 * The Import teammate window. Opens from a website Import link (`opensecond://import/teammate/<slug>`) already
 * filled in, or from the workspace menu for someone to paste an import code (`opensecond:teammate/<slug>`).
 */
export declare function ImportTeammateDialog({ open, initialCode, reachable, onClose, host: hostOverride, ui: uiOverride, }: ImportTeammateDialogProps): import("react").JSX.Element;
