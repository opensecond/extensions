import type { AgentRow } from "@opensecond/api-types";
import { type TeammateRole } from "./cast.js";
import { type AgentsDesktopHost, type AgentsDesktopUiKit } from "./types.js";
export type W6Decision = "ask" | "allow" | "never";
export interface W6DecisionRow {
    id: string;
    title: string;
    detail?: string;
    value: W6Decision;
}
export interface W6CastMember {
    id: string;
    role: TeammateRole;
    name: string;
    what: string;
}
/** "22:00" -> "10:00 PM". */
export declare function clockLabel(hhmm: string): string;
/** Pure derivation of the W6 cast strip from workspace agents (or demo cast). */
export declare function deriveCastStrip(agents: readonly AgentRow[] | null | undefined, demoCast?: readonly W6CastMember[] | null): W6CastMember[];
/** Who is on the team: the Lead, then every teammate, each with the character that draws it. */
export declare function useCastStrip(demoCast: readonly W6CastMember[] | null, hostOverride?: AgentsDesktopHost): W6CastMember[];
export interface W6TeammatesPrivacyProps {
    decisions: readonly W6DecisionRow[] | null;
    cast: readonly W6CastMember[];
    demo: boolean;
    host?: AgentsDesktopHost;
    ui?: Partial<AgentsDesktopUiKit>;
}
/**
 * W6.5 Teammates & approvals beside Privacy and Notifications.
 */
export declare function W6TeammatesPrivacy({ decisions, cast, demo, host: hostOverride, ui: uiOverride }: W6TeammatesPrivacyProps): import("react").JSX.Element;
