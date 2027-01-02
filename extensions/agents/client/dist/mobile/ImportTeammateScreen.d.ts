import type { TeammateImportResult } from "@opensecond/api-types";
import { type AgentsMobileHost } from "./types.js";
export interface ImportTeammateScreenProps {
    /** Initial teammate slug passed from a deep link or route param. */
    readonly slug?: string | null;
    /** Optional custom import handler; defaults to `host.client.importTeammate(slug)`. */
    readonly onImportTeammate?: (slug: string) => Promise<TeammateImportResult>;
    /** Optional callback invoked after a successful import; defaults to opening the room or navigating back. */
    readonly onImported?: (result: TeammateImportResult) => void;
    readonly host?: AgentsMobileHost;
}
/**
 * Shared teammate import screen: opened via `opensecond://import/teammate/<slug>` or pasted `opensecond:teammate/<slug>`.
 * Nothing is added until confirmed; once added, its conversation opens.
 */
export declare function ImportTeammateScreen({ slug: initialSlug, onImportTeammate, onImported, host: hostOverride }: ImportTeammateScreenProps): import("react").JSX.Element;
