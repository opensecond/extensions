/** What Focus is, in two plain lines. */
export const focusExplainer = [
    "Focus keeps track of what you're working on in each channel.",
    "It follows your messages, task plans and anything you pin, so replies stay on track.",
];
/** The one action while Focus is off. */
export const turnOnFocus = "Turn on Focus";
/** The quiet link to where how Focus reads messages is chosen. */
export const builtinAiLinkLabel = "Uses Built-in AI & Privacy settings →";
/** Where that link goes: the Privacy group, opened at its Built-in AI section. */
export const builtinAiPlace = { group: "privacy", focus: "builtin-ai" };
/** Each way of reading by the name the server gives it. */
const modeLabels = {
    auto_lite: "Ember Lite",
    perceive_local: "Local on this device",
    custom_endpoint: "Your own model",
    manual_and_tasks_only: "Manual only",
};
/** A mode in effect as one of the four ways: an older server's `llm_structured` is a custom model. */
export function readingMode(mode) {
    return mode === "llm_structured" ? "custom_endpoint" : mode;
}
/** The label a way goes by. */
export function modeLabel(mode) {
    return modeLabels[readingMode(mode)];
}
/** Whether Focus is on: the config and its status agree, and an older status without the flag counts as on. */
export function focusOn(config) {
    return config.enabled && config.status.enabled !== false;
}
/** What turning Focus on or off sends. */
export function toggleUpdate(on) {
    return { enabled: on };
}
/** How Focus stands, in a line: what reads messages now, and a hint when that isn't what was picked. */
export function focusStatusLine(status) {
    if (status.enabled === false)
        return { text: "Off", tone: "muted", hint: null };
    const now = readingMode(status.mode);
    const label = status.label.trim() || modeLabel(now);
    const falling = status.configuredMode != null && status.configuredMode !== now;
    const hint = status.hint?.trim() || null;
    if (now === "manual_and_tasks_only") {
        return { text: `${label} · task plans and pins`, tone: falling ? "warning" : "muted", hint };
    }
    return { text: `Using ${label}`, tone: falling ? "warning" : "done", hint };
}
/** The health line: how many messages Focus passed over lately, and why; null when none. */
export function focusHealthLine(status) {
    const n = status.abstainedTurns;
    if (n <= 0)
        return null;
    const reason = status.lastAbstainReason?.trim();
    return `Passed over ${n} ${n === 1 ? "message" : "messages"}${reason ? ` · last: ${reason}` : ""}`;
}
/**
 * Why Focus isn't reading messages on its own, with one tap to fix it: while the picked Built-in AI can't run
 * (Ember Lite without a sign-in, a custom model without an address) and nothing else reads them. Null when
 * Focus is off, or something reads messages (signed in, or local on this device).
 */
export function readingNotice(status, hasAccount) {
    const hint = status.hint?.trim();
    if (status.enabled === false || !hint || readingMode(status.mode) !== "manual_and_tasks_only")
        return null;
    const line = "Until then, Focus follows task plans and anything you pin.";
    if (status.configuredMode === "auto_lite" && hasAccount) {
        return { title: "Sign in to turn on automatic Focus via Ember Lite", line, action: { label: "Sign in", to: "Account" } };
    }
    return { title: hint, line, action: { label: "Built-in AI settings", to: builtinAiPlace } };
}
/** Returns `true` when a Focus step has reached a terminal completed or skipped state. */
export function isStepDone(step) {
    return step.status === "done" || step.status === "skipped";
}
/** Preview Mode demo Focus state used when a host shell has no connected server. */
export function previewFocusState(roomId) {
    return {
        roomId,
        scopeId: `room:${roomId}`,
        activeFrameId: "p",
        stack: ["p"],
        returnStack: [],
        edges: [],
        candidates: [],
        recentSignals: [],
        updatedAt: 0,
        frames: [
            {
                id: "p",
                title: "Alpha 14 release notes",
                summary: "Draft the notes and group the changelog by area.",
                status: "active",
                origin: "manual",
                pinned: true,
                progress: 0.5,
                priority: 1,
                activation: 1,
                completedWeight: 2,
                totalWeight: 4,
                readyStepCount: 2,
                blockedStepCount: 0,
                descendantCount: 0,
                recentTurnCount: 0,
                constraints: [],
                keywords: [],
                taskId: null,
                updatedAt: 0,
            },
        ],
        steps: ["Collect merged changes", "Group by area", "Write the summary", "Ask for approval"].map((title, i) => ({
            id: `s${i}`,
            frameId: "p",
            title,
            status: i < 2 ? "done" : i > 2 ? "todo" : "doing",
            ready: i >= 2,
            blockedBy: [],
            weight: 1,
            updatedAt: 0,
        })),
        extraction: {
            enabled: true,
            mode: "auto_lite",
            configuredMode: "auto_lite",
            label: "Ember Lite",
            hint: null,
            perceiveReady: false,
            structuredConfigured: false,
            abstainedTurns: 0,
            lastAbstainReason: null,
        },
    };
}
/** Extracts a finite numeric `roomId` from a live Focus event payload, or `undefined` for global/unscoped events. */
export function extractEventRoomId(event) {
    const payload = event.payload;
    if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
        return undefined;
    }
    const roomId = payload.roomId;
    return typeof roomId === "number" && Number.isFinite(roomId) ? roomId : undefined;
}
