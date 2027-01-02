/** The space after your turn: generous, so each exchange reads as one. */
export const USER_TURN_GAP = 40;
/** Your bubble: r22 (the house bubble radius), at most 70% of the column, 14.5/22 words. */
export function userBubbleSurface(colors, radius) {
    return {
        backgroundColor: colors.bubbleMine,
        borderRadius: radius.bubble,
        paddingHorizontal: 16,
        paddingVertical: 10,
    };
}
/** The inline "Needs you" card above the composer: an r28 capsule card on the composer's tone. */
export function needsYouCardSurface(colors, radius, hairline) {
    return {
        backgroundColor: colors.surfaceRaised,
        borderColor: colors.border,
        borderWidth: hairline,
        borderRadius: radius.composer,
        paddingHorizontal: 20,
        paddingVertical: 16,
        gap: 6,
    };
}
/** "1m 4s": seconds under a minute, minutes and seconds under an hour, then hours and minutes. */
export function formatWorkedFor(ms) {
    const total = Math.max(1, Math.round(ms / 1000));
    if (total < 60)
        return `${total}s`;
    const minutes = Math.floor(total / 60);
    const seconds = total % 60;
    if (minutes < 60)
        return seconds > 0 ? `${minutes}m ${seconds}s` : `${minutes}m`;
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    return rest > 0 ? `${hours}h ${rest}m` : `${hours}h`;
}
/** The recap's words: "Worked for 1m 4s", or the step count when the time is not known. */
export function recapLabel(workedMs, steps) {
    if (typeof workedMs === "number" && workedMs > 0)
        return `Worked for ${formatWorkedFor(workedMs)}`;
    return `Worked through ${steps} ${steps === 1 ? "step" : "steps"}`;
}
/** How long the reply at `index` took: from your turn before it to the reply. Only for replies with a trace. */
export function workedDurationMs(chat, index) {
    const reply = chat[index];
    if (!reply || reply.mine || reply.event || !reply.trace)
        return null;
    const end = reply.at ? Date.parse(reply.at) : Number.NaN;
    if (Number.isNaN(end))
        return null;
    for (let i = index - 1; i >= 0; i -= 1) {
        const prev = chat[i];
        if (prev.event)
            continue;
        if (!prev.mine)
            return null;
        const start = prev.at ? Date.parse(prev.at) : Number.NaN;
        return Number.isNaN(start) || end <= start ? null : end - start;
    }
    return null;
}
const GENERIC = new Set(["", "working", "working…", "working...", "thinking", "thinking…", "thinking..."]);
function stripEllipsis(value) {
    return (value?.trim() ?? "").replace(/(?:…|\.\.\.)$/, "").trim();
}
function concrete(value) {
    const word = stripEllipsis(value);
    return GENERIC.has(word.toLowerCase()) ? null : word;
}
/** The newest concrete value in a list, scanning from the end. */
function latestConcrete(values) {
    for (let i = values.length - 1; i >= 0; i -= 1) {
        const word = concrete(values[i]);
        if (word)
            return word;
    }
    return null;
}
/**
 * The one word shown while a turn runs (no timer beside it): the reasoning heading, else what it is
 * doing. When both are generic it holds the latest concrete step (or step group) instead of snapping
 * back to "Thinking" between fast tool calls; with none, "Thinking".
 */
export function phaseWord(doing, thinkingHeading, steps = [], groups = []) {
    return (concrete(thinkingHeading) ??
        concrete(doing) ??
        latestConcrete(steps.filter((s) => s.kind !== "thinking").map((s) => s.label)) ??
        latestConcrete(groups.map((g) => g.summary)) ??
        "Thinking");
}
export const HELPER_GLYPHS = ["sparkles-outline", "sunny-outline", "flame-outline", "bulb-outline", "heart", "flag"];
/** A helper's identity (hue 1–6 and glyph), stable per id; its status never changes it. */
export function helperIdentity(id) {
    let h = 0;
    for (let i = 0; i < id.length; i += 1)
        h = (h * 31 + id.charCodeAt(i)) >>> 0;
    return { hue: ((h % 6) + 1), glyph: HELPER_GLYPHS[Math.floor(h / 6) % HELPER_GLYPHS.length] };
}
export function helperHueColor(colors, hue) {
    const list = [colors.agentHue1, colors.agentHue2, colors.agentHue3, colors.agentHue4, colors.agentHue5, colors.agentHue6];
    return list[(((hue - 1) % 6) + 6) % 6];
}
/** The plain word beside a helper chip. */
export function helperStatusWord(status) {
    if (status === "done")
        return "finished";
    if (status === "failed")
        return "stopped";
    return "working";
}
const REVIEW_KINDS = new Set(["payment", "credential", "secret", "account_security"]);
/** Money, credentials, account security and files open the full request instead of deciding from the card. */
export function approvalNeedsFullReview(approval) {
    if (REVIEW_KINDS.has(approval.kind))
        return true;
    if (typeof approval.amountCents === "number" && approval.amountCents > 0)
        return true;
    return Boolean(approval.files && approval.files.length > 0);
}
/** Returns whether an approval request is pending and waiting on the owner. */
export function waitsOnYou(approval) {
    return approval.state === "pending" && approval.waitsOnOwner === true;
}
/** The oldest request waiting on you that asks in this room (an agent's room, else the main room). */
export function roomApprovalAsk(approvals, agents, room, mainRoom) {
    return (approvals ?? [])
        .filter((a) => waitsOnYou(a))
        .filter((a) => (agents?.find((ag) => ag.id === a.agent)?.room ?? mainRoom) === room)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0];
}
