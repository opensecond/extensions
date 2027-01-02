import type { TeammateRole } from "./cast.js";
export type StarterId = "brief" | "renewals" | "releases" | "scout";
export interface StarterTeammate {
    id: StarterId;
    role: TeammateRole;
    name: string;
    /** Its plain Tuesday job. */
    job: string;
    /** A day in its life, shown on the card. */
    moment: {
        title: string;
        when: string;
    };
    /** The ready-made teammate it brings in; the Lead does the daily brief itself, so it has none. */
    preset: string | null;
    /** Picked for you, so one tap carries on. */
    preselected: boolean;
}
/** Minimal structural client accepted by {@link importStarterTeammates}. */
export interface StarterTeammatesClient {
    importTeammate(slug: string): Promise<unknown>;
    updateBriefingsConfig(config: {
        reportDigestEnabled: boolean;
        meetingPrepEnabled: boolean;
    }): Promise<unknown>;
}
/** The four first teammates offered during setup, in the order they show. */
export declare const STARTER_TEAMMATES: readonly StarterTeammate[];
export declare const DEFAULT_STARTER_PICKS: readonly StarterId[];
export interface StarterImportOutcome {
    /** Teammates that joined (or were already there). */
    added: StarterId[];
    /** Teammates the server couldn't add, with why. */
    failed: {
        id: StarterId;
        reason: string;
    }[];
    /** The server is a release behind and has no ready-made teammates yet. */
    unsupported: boolean;
}
/**
 * Brings in the picked teammates. The daily brief needs no import: it turns on the Lead's morning digest and meeting
 * prep. A server without teammates (404/405/501) is not an error; the person can add them later.
 */
export declare function importStarterTeammates(client: StarterTeammatesClient, picks: readonly StarterId[]): Promise<StarterImportOutcome>;
