import type { OpenSecondState } from "@opensecond/api-types";
import { type TeammateRole } from "./cast.js";
/** What one teammate card shows (W4.2). */
export interface TeammateCardModel {
    id: string;
    name: string;
    role: TeammateRole;
    /** What it is for ("Billing, tests and releases"). */
    line: string;
    /** What it is doing now, or what waits on you. */
    status: {
        tone: "ok" | "sun" | "quiet";
        text: string;
    };
    /** The quiet footer ("3 chats · 12 notes · GitHub"). */
    footer: string;
    /** The room the teammate works in, when it has its own. */
    room?: number;
}
/** A teammate the Lead drafted from a description, before you add it. */
export interface TeammateDraft {
    name: string;
    detail: string;
    rows: readonly {
        k: string;
        v: string;
    }[];
}
/** What each character is for when its teammate has no description of its own. */
export declare const ROLE_LINES: Readonly<Record<TeammateRole, string>>;
/** Ready-made teammates to start from (the Template tab). */
export declare const TEAMMATE_TEMPLATES: readonly {
    role: Exclude<TeammateRole, "lead">;
    name: string;
    description: string;
}[];
/**
 * The roster from the workspace's own state: the Lead first, then every teammate, each drawn as its character with what
 * waits on you and how many chats it is in. Notes and connected apps per teammate are not in the state yet, so the
 * footer counts chats only.
 */
export declare function liveTeammates(state: Pick<OpenSecondState, "agents" | "emberName" | "rooms"> | null | undefined, personas?: Readonly<Record<string, string>>): TeammateCardModel[];
/** W4.2 as the approved frame draws it (`?demo=1`). */
export declare const DEMO_TEAMMATES: readonly TeammateCardModel[];
export declare const DEMO_DESCRIPTION = "Someone who watches Seattle rentals under $2,400 near Capitol Hill and tells me only the good ones.";
export declare const DEMO_DRAFT: TeammateDraft;
/** A teammate's id from its name: lowercase words joined by hyphens. */
export declare function teammateIdFor(name: string): string;
