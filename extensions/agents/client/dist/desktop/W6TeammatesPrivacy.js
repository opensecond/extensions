import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useMemo, useState } from "react";
import { TEAMMATE_CAST, castRoleFor } from "./cast.js";
import { CastTile } from "./TeammateAvatar.js";
import { useAgentsDesktopHost, useAgentsDesktopUiKit, } from "./types.js";
const DECISIONS = [
    { value: "ask", label: "Ask me" },
    { value: "allow", label: "Allow" },
    { value: "never", label: "Never" },
];
const LOCK_AFTER = [
    { value: "60000", label: "1 minute" },
    { value: "300000", label: "5 minutes" },
    { value: "900000", label: "15 minutes" },
    { value: "1800000", label: "30 minutes" },
];
const QUIET_RANGES = [
    { start: "22:00", end: "07:00" },
    { start: "21:00", end: "07:00" },
    { start: "23:00", end: "08:00" },
];
const DEFAULT_QUIET_HOURS = { enabled: false, start: "22:00", end: "07:00" };
/** "22:00" -> "10:00 PM". */
export function clockLabel(hhmm) {
    const [h, m] = hhmm.split(":").map((x) => Number.parseInt(x, 10));
    if (!Number.isFinite(h) || !Number.isFinite(m))
        return hhmm;
    const d = new Date(2026, 0, 1, h, m);
    return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}
/** Pure derivation of the W6 cast strip from workspace agents (or demo cast). */
export function deriveCastStrip(agents, demoCast = null) {
    if (demoCast)
        return [...demoCast];
    const rows = [{ id: "main", role: "lead", name: "Lead", what: "Plans and asks" }];
    for (const a of agents ?? []) {
        if (a.id === "main" || !a.enabled)
            continue;
        const role = castRoleFor(a);
        rows.push({
            id: a.id,
            role,
            name: a.name,
            what: (a.pendingApprovals ?? 0) > 0 ? `${a.pendingApprovals} waiting` : TEAMMATE_CAST[role].label,
        });
    }
    return rows.slice(0, 6);
}
/** Who is on the team: the Lead, then every teammate, each with the character that draws it. */
export function useCastStrip(demoCast, hostOverride) {
    const host = useAgentsDesktopHost(hostOverride);
    const agents = host.agents ?? host.state?.agents;
    return useMemo(() => deriveCastStrip(agents, demoCast), [agents, demoCast]);
}
function W6Section({ title, detail, testId, id, children, }) {
    return (_jsxs("section", { id: id, "data-testid": testId, className: "w6-sec", children: [_jsxs("header", { className: "w6-sec-h", children: [_jsx("h2", { children: title }), _jsx("p", { children: detail })] }), children] }));
}
/**
 * W6.5 Teammates & approvals beside Privacy and Notifications.
 */
export function W6TeammatesPrivacy({ decisions, cast, demo, host: hostOverride, ui: uiOverride }) {
    const host = useAgentsDesktopHost(hostOverride);
    const { Icon, WarmDot, WarmLabel, WarmSelect, WarmSettingRow, WarmSwitch } = useAgentsDesktopUiKit(uiOverride);
    const bridge = host.lockBridge;
    const [lock, setLock] = useState(null);
    const [quiet, setQuiet] = useState(() => {
        const base = host.loadQuietHours ? host.loadQuietHours() : DEFAULT_QUIET_HOURS;
        return demo ? { ...base, enabled: true, start: "22:00", end: "07:00" } : base;
    });
    const [picks, setPicks] = useState({});
    const [waiting, setWaiting] = useState("always");
    const [finished, setFinished] = useState("badge");
    const [previews, setPreviews] = useState(false);
    const [demoLock, setDemoLock] = useState({ enabled: true, lockOnHide: true, idleTimeoutMs: 900_000 });
    useEffect(() => {
        if (demo || !bridge)
            return undefined;
        let live = true;
        bridge
            .getStatus()
            .then((snap) => {
            if (live)
                setLock(snap);
        })
            .catch(() => undefined);
        const off = bridge.onChange((next) => {
            if (live)
                setLock(next);
        });
        return () => {
            live = false;
            off();
        };
    }, [bridge, demo]);
    const lockPrefs = (patch) => {
        if (demo || !bridge) {
            setDemoLock((d) => ({ ...d, ...patch }));
            return;
        }
        bridge
            .updatePrefs(patch)
            .then((next) => setLock(next))
            .catch((err) => host.toast?.({
            title: "Could not update app lock",
            description: err instanceof Error ? err.message : "Error",
            tone: "danger",
        }));
    };
    const updateQuiet = (next) => {
        setQuiet(demo || !host.saveQuietHours ? next : host.saveQuietHours(next));
    };
    const lockOn = demo || !bridge ? demoLock.enabled : (lock?.enabled ?? false);
    const idle = String(demo || !bridge ? demoLock.idleTimeoutMs : (lock?.idleTimeoutMs ?? 300_000));
    const hideOn = demo || !bridge ? demoLock.lockOnHide : (lock?.lockOnHide ?? true);
    const range = `${quiet.start}-${quiet.end}`;
    const ranges = QUIET_RANGES.some((r) => `${r.start}-${r.end}` === range)
        ? QUIET_RANGES
        : [{ start: quiet.start, end: quiet.end }, ...QUIET_RANGES];
    return (_jsxs("div", { className: "w6-cols", "data-testid": "w6-teammates-privacy", children: [_jsx("div", { children: _jsxs(W6Section, { title: "Teammates & approvals", detail: "What needs your yes, for every teammate.", testId: "w6-approvals", children: [_jsxs(WarmLabel, { className: "mt-1 mb-1 flex justify-between", children: [_jsx("span", { children: "Always asks you" }), _jsx("span", { className: "normal-case tracking-normal font-medium", children: "Locked" })] }), _jsx("div", { className: "wk-card wk-rows", children: ["Paying or moving money", "Deleting files or messages"].map((t) => (_jsx(WarmSettingRow, { title: t, control: _jsxs("span", { className: "w6-locked", children: [_jsx(Icon, { name: "lock", "aria-hidden": "true", className: "h-3.5 w-3.5" }), "Always"] }) }, t))) }), decisions && (_jsxs(_Fragment, { children: [_jsx(WarmLabel, { className: "mt-3.5 mb-1", children: "You decide" }), _jsx("div", { className: "wk-card wk-rows", "data-testid": "w6-decisions", children: decisions.map((d) => (_jsx(WarmSettingRow, { title: d.title, detail: d.detail, control: _jsx(WarmSelect, { label: d.title, value: picks[d.id] ?? d.value, onChange: (v) => setPicks((p) => ({ ...p, [d.id]: v })), options: DECISIONS }) }, d.id))) })] })), cast.length > 0 && (_jsx("div", { className: "wk-card w6-cast", "data-testid": "w6-cast", children: cast.map((c) => (_jsxs("div", { children: [_jsx(CastTile, { role: c.role, size: 38, radius: 12 }), _jsx("b", { children: c.name }), _jsx("span", { className: "w6-cast-what", children: c.what })] }, c.id))) }))] }) }), _jsxs("div", { children: [_jsx(W6Section, { title: "Privacy", detail: "Lock the app and keep things private.", testId: "w6-privacy", id: "w6-privacy", children: _jsxs("div", { className: "wk-card wk-rows", children: [_jsx(WarmSettingRow, { title: lock?.biometricAvailable || demo ? "Lock with Touch ID" : "Lock the app", detail: "When you open the app and after you're away", control: _jsx(WarmSwitch, { checked: lockOn, onChange: (enabled) => lockPrefs({ enabled }), label: "Lock the app", testId: "w6-lock" }) }), _jsx(WarmSettingRow, { title: "Lock after", control: _jsx(WarmSelect, { label: "Lock after", value: idle, disabled: !lockOn, onChange: (v) => lockPrefs({ idleTimeoutMs: Number(v) }), options: LOCK_AFTER }) }), _jsx(WarmSettingRow, { title: "Hide the window in the app switcher", detail: "Blanks the screen when OpenSecond is hidden", control: _jsx(WarmSwitch, { checked: hideOn, disabled: !lockOn, onChange: (lockOnHide) => lockPrefs({ lockOnHide }), label: "Hide the window in the app switcher" }) })] }) }), _jsx(W6Section, { title: "Notifications", detail: "When teammates may interrupt you.", testId: "w6-notifications", id: "w6-notifications", children: _jsxs("div", { className: "wk-card wk-rows", children: [demo && (_jsxs(_Fragment, { children: [_jsx(WarmSettingRow, { lead: _jsx(WarmDot, { tone: "sun", ring: true }), title: "Waiting for your yes", detail: "Always, even in quiet hours", control: _jsx(WarmSelect, { label: "Waiting for your yes", value: waiting, onChange: setWaiting, options: [
                                                    { value: "always", label: "Always" },
                                                    { value: "awake", label: "Outside quiet hours" },
                                                ] }) }), _jsx(WarmSettingRow, { title: "Finished tasks", control: _jsx(WarmSelect, { label: "Finished tasks", value: finished, onChange: setFinished, options: [
                                                    { value: "badge", label: "Badge only" },
                                                    { value: "banner", label: "Banner" },
                                                    { value: "off", label: "Off" },
                                                ] }) }), _jsx(WarmSettingRow, { title: "Show message previews", control: _jsx(WarmSwitch, { checked: previews, onChange: setPreviews, label: "Show message previews" }) })] })), _jsx(WarmSettingRow, { title: "Quiet hours", detail: "No check-ins or sounds", control: _jsxs(_Fragment, { children: [_jsx(WarmSelect, { label: "Quiet hours", value: range, disabled: !quiet.enabled, onChange: (v) => {
                                                    const [start, end] = v.split("-");
                                                    if (start && end)
                                                        updateQuiet({ ...quiet, start, end });
                                                }, options: ranges.map((r) => ({ value: `${r.start}-${r.end}`, label: `${clockLabel(r.start)} – ${clockLabel(r.end)}` })) }), _jsx(WarmSwitch, { checked: quiet.enabled, onChange: (enabled) => updateQuiet({ ...quiet, enabled }), label: "Quiet hours on", testId: "w6-quiet" })] }) })] }) })] })] }));
}
