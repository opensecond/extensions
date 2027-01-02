import { isMissingAgentRoute } from "../api.js";
/** The four first teammates offered during setup, in the order they show. */
export const STARTER_TEAMMATES = [
    {
        id: "brief",
        role: "lead",
        name: "Daily Brief & Inbox",
        job: "Spots what needs you each morning and drafts replies.",
        moment: { title: "3 replies drafted", when: "Tuesday, 7:00 AM" },
        preset: null,
        preselected: true,
    },
    {
        id: "renewals",
        role: "everyday",
        name: "Calendar & Renewals",
        job: "Catches expiring IDs, bills, and travel changes ahead of time.",
        moment: { title: "Passport: 7 weeks left", when: "Tuesday, 9:30 AM" },
        preset: "auto-renewal-watcher",
        preselected: true,
    },
    {
        id: "releases",
        role: "coder",
        name: "Coding & Releases",
        job: "Watches PRs, runs checks, and pings you when ready to merge.",
        moment: { title: "Checks passed, ready to merge", when: "Tuesday, 1:45 PM" },
        preset: "stale-pr-ci-unblocker",
        preselected: true,
    },
    {
        id: "scout",
        role: "scout",
        name: "Research & Scout",
        job: "Keeps an eye on competitors and new models; only taps you when it matters.",
        moment: { title: "A rival cut prices by $10", when: "Tuesday, 4:20 PM" },
        preset: "competitor-pricing-radar",
        preselected: false,
    },
];
export const DEFAULT_STARTER_PICKS = STARTER_TEAMMATES.filter((t) => t.preselected).map((t) => t.id);
/**
 * Brings in the picked teammates. The daily brief needs no import: it turns on the Lead's morning digest and meeting
 * prep. A server without teammates (404/405/501) is not an error; the person can add them later.
 */
export async function importStarterTeammates(client, picks) {
    const chosen = STARTER_TEAMMATES.filter((t) => picks.includes(t.id));
    const outcome = { added: [], failed: [], unsupported: false };
    await Promise.all(chosen.map(async (t) => {
        try {
            if (t.preset)
                await client.importTeammate(t.preset);
            else
                await client.updateBriefingsConfig({ reportDigestEnabled: true, meetingPrepEnabled: true });
            outcome.added.push(t.id);
        }
        catch (err) {
            if (isMissingAgentRoute(err)) {
                outcome.unsupported = true;
                return;
            }
            outcome.failed.push({ id: t.id, reason: err instanceof Error ? err.message : "Couldn't add it" });
        }
    }));
    const order = (id) => STARTER_TEAMMATES.findIndex((t) => t.id === id);
    outcome.added.sort((a, b) => order(a) - order(b));
    return outcome;
}
