import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createMemoryHostStorage, createNoopHostUi, } from "@opensecond/client-kernel";
import { LIGHT_COLORS, MOTION_DURATION_MS, MOTION_EASING, RADII, SPACING, TYPOGRAPHY } from "@opensecond/design-tokens";
import { createBrowserClient } from "../api.js";
import { DEMO_BROWSER, DEMO_BROWSER_THREAD, EMPTY_BROWSER_INFO, PREVIEW_BROWSER, applyLocalBrowserInput, getOrCreateBrowserDevice, isMine as isOwnedByDevice, isUnclaimed as isHandoffUnclaimed, splitUrl, } from "../model.js";
const LazyBrowserDemoPage = lazy(() => import("./BrowserDemoPage.js"));
const C = {
    bg: `var(--eh-bg, ${LIGHT_COLORS.bgPrimary})`,
    bgSecondary: `var(--eh-bg-secondary, ${LIGHT_COLORS.bgSecondary})`,
    surface: `var(--eh-surface, ${LIGHT_COLORS.surfaceL1})`,
    cardBg: `var(--eh-card-bg, ${LIGHT_COLORS.surfaceL2})`,
    raised: `var(--eh-surface-raised, ${LIGHT_COLORS.surfaceL3})`,
    selected: `var(--eh-selected-bg, ${LIGHT_COLORS.selectedBg})`,
    borderLight: `var(--eh-border-subtle, ${LIGHT_COLORS.borderLight})`,
    border: `var(--eh-border, ${LIGHT_COLORS.borderDefault})`,
    borderHeavy: `var(--eh-border-heavy, ${LIGHT_COLORS.borderHeavy})`,
    text: `var(--eh-text, ${LIGHT_COLORS.textPrimary})`,
    textMuted: `var(--eh-text-muted, ${LIGHT_COLORS.textSecondary})`,
    textFaint: `var(--eh-text-faint, ${LIGHT_COLORS.textTertiary})`,
    cta: `var(--eh-cta, ${LIGHT_COLORS.cta})`,
    ctaFg: `var(--eh-cta-fg, ${LIGHT_COLORS.ctaFg})`,
    sun: `var(--eh-sun, ${LIGHT_COLORS.sun})`,
    sunSoft: `var(--eh-sun-soft, ${LIGHT_COLORS.sunSoft})`,
    sunInk: `var(--eh-sun-ink, ${LIGHT_COLORS.sunInk})`,
    success: `var(--eh-success, ${LIGHT_COLORS.statusSuccess})`,
    dangerSoft: `var(--eh-danger-soft, ${LIGHT_COLORS.statusErrorBg})`,
    dangerText: `var(--eh-danger-text, ${LIGHT_COLORS.statusErrorText})`,
};
const TRANSITION = `${MOTION_DURATION_MS.fast}ms ${MOTION_EASING.standard}`;
const S = {
    page: {
        display: "flex",
        flexDirection: "column",
        flex: "1 1 0%",
        minHeight: 0,
        width: "100%",
        height: "100%",
        backgroundColor: C.bg,
        color: C.text,
        fontSize: TYPOGRAPHY.body.fontSize,
    },
    header: {
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: SPACING.md,
        minHeight: 56,
        padding: `${SPACING.sm}px ${SPACING.xl}px`,
        borderBottom: `1px solid ${C.borderLight}`,
        flexShrink: 0,
    },
    button: (variant = "default") => ({
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        height: 30,
        padding: variant === "quiet" ? "0 8px" : `0 ${SPACING.md}px`,
        borderRadius: RADII.full,
        border: variant === "default" ? `1px solid ${C.border}` : "1px solid transparent",
        backgroundColor: variant === "ink" ? C.cta : variant === "sun" ? C.sun : variant === "quiet" ? "transparent" : C.surface,
        color: variant === "ink" ? C.ctaFg : variant === "sun" ? C.sunInk : C.text,
        fontSize: TYPOGRAPHY.caption.fontSize + 1,
        fontWeight: 500,
        cursor: "pointer",
        whiteSpace: "nowrap",
        transition: `background-color ${TRANSITION}`,
    }),
    iconBtn: {
        width: 30,
        height: 30,
        display: "grid",
        placeItems: "center",
        borderRadius: RADII.full,
        border: "none",
        backgroundColor: "transparent",
        color: C.textMuted,
        cursor: "pointer",
        padding: 0,
        flexShrink: 0,
    },
    turnCard: {
        padding: "14px 16px",
        borderRadius: 16,
        backgroundColor: C.sunSoft,
        border: `1px solid ${C.borderLight}`,
    },
    problem: {
        display: "flex",
        alignItems: "center",
        gap: SPACING.sm,
        borderRadius: 12,
        padding: `${SPACING.sm}px ${SPACING.md}px`,
        backgroundColor: C.dangerSoft,
        color: C.dangerText,
        fontSize: TYPOGRAPHY.caption.fontSize,
    },
    label: {
        fontSize: TYPOGRAPHY.micro.fontSize,
        fontWeight: 600,
        letterSpacing: "0.04em",
        textTransform: "uppercase",
        color: C.textFaint,
    },
    ctxRow: {
        display: "flex",
        alignItems: "center",
        gap: 10,
        minHeight: 40,
        borderBottom: `1px solid ${C.borderLight}`,
        fontSize: TYPOGRAPHY.body.fontSize,
    },
    tag: {
        display: "inline-flex",
        alignItems: "center",
        gap: 7,
        fontSize: TYPOGRAPHY.caption.fontSize,
        fontWeight: 500,
        color: C.textMuted,
        whiteSpace: "nowrap",
    },
};
function BrowserIcon({ name, size = 14 }) {
    const paths = {
        globe: (_jsxs(_Fragment, { children: [_jsx("circle", { cx: "12", cy: "12", r: "10" }), _jsx("line", { x1: "2", y1: "12", x2: "22", y2: "12" }), _jsx("path", { d: "M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" })] })),
        lock: (_jsxs(_Fragment, { children: [_jsx("rect", { x: "3", y: "11", width: "18", height: "11", rx: "2", ry: "2" }), _jsx("path", { d: "M7 11V7a5 5 0 0 1 10 0v4" })] })),
        play: _jsx("polygon", { points: "5 3 19 12 5 21 5 3" }),
        pause: (_jsxs(_Fragment, { children: [_jsx("rect", { x: "6", y: "4", width: "4", height: "16" }), _jsx("rect", { x: "14", y: "4", width: "4", height: "16" })] })),
        check: _jsx("polyline", { points: "20 6 9 17 4 12" }),
        "pointer-click": (_jsxs(_Fragment, { children: [_jsx("path", { d: "M9 9l5 12 1.8-5.2L21 14z" }), _jsx("path", { d: "M7.2 2.2L8 5.1" }), _jsx("path", { d: "M5.1 8L2.2 7.2" })] })),
        alert: (_jsxs(_Fragment, { children: [_jsx("path", { d: "M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" }), _jsx("line", { x1: "12", y1: "9", x2: "12", y2: "13" }), _jsx("line", { x1: "12", y1: "17", x2: "12.01", y2: "17" })] })),
        plus: (_jsxs(_Fragment, { children: [_jsx("line", { x1: "12", y1: "5", x2: "12", y2: "19" }), _jsx("line", { x1: "5", y1: "12", x2: "19", y2: "12" })] })),
        "arrow-up": (_jsxs(_Fragment, { children: [_jsx("line", { x1: "12", y1: "19", x2: "12", y2: "5" }), _jsx("polyline", { points: "5 12 12 5 19 12" })] })),
        "arrow-left": (_jsxs(_Fragment, { children: [_jsx("line", { x1: "19", y1: "12", x2: "5", y2: "12" }), _jsx("polyline", { points: "12 19 5 12 12 5" })] })),
        "arrow-right": (_jsxs(_Fragment, { children: [_jsx("line", { x1: "5", y1: "12", x2: "19", y2: "12" }), _jsx("polyline", { points: "12 5 19 12 12 19" })] })),
        refresh: (_jsxs(_Fragment, { children: [_jsx("polyline", { points: "23 4 23 10 17 10" }), _jsx("path", { d: "M20.49 15a9 9 0 1 1-2.12-9.36L23 10" })] })),
        undo: (_jsxs(_Fragment, { children: [_jsx("polyline", { points: "1 4 1 10 7 10" }), _jsx("path", { d: "M3.51 15a9 9 0 1 0 2.13-9.36L1 10" })] })),
        x: (_jsxs(_Fragment, { children: [_jsx("line", { x1: "18", y1: "6", x2: "6", y2: "18" }), _jsx("line", { x1: "6", y1: "6", x2: "18", y2: "18" })] })),
        "external-link": (_jsxs(_Fragment, { children: [_jsx("path", { d: "M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" }), _jsx("polyline", { points: "15 3 21 3 21 9" }), _jsx("line", { x1: "10", y1: "14", x2: "21", y2: "3" })] })),
        maximize: (_jsxs(_Fragment, { children: [_jsx("polyline", { points: "15 3 21 3 21 9" }), _jsx("polyline", { points: "9 21 3 21 3 15" }), _jsx("line", { x1: "21", y1: "3", x2: "14", y2: "10" }), _jsx("line", { x1: "3", y1: "21", x2: "10", y2: "14" })] })),
        minimize: (_jsxs(_Fragment, { children: [_jsx("polyline", { points: "4 14 10 14 10 20" }), _jsx("polyline", { points: "20 10 14 10 14 4" }), _jsx("line", { x1: "14", y1: "10", x2: "21", y2: "3" }), _jsx("line", { x1: "3", y1: "21", x2: "10", y2: "14" })] })),
        "chevron-up": _jsx("polyline", { points: "18 15 12 9 6 15" }),
        "chevron-down": _jsx("polyline", { points: "6 9 12 15 18 9" }),
    };
    return (_jsx("svg", { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.75, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true", style: { flexShrink: 0 }, children: paths[name] }));
}
function Bolded({ text }) {
    return (_jsx(_Fragment, { children: text.split(/\*\*(.+?)\*\*/).map((part, i) => i % 2 === 1 ? (_jsx("b", { style: { fontWeight: 600 }, children: part }, i)) : (_jsx("span", { children: part }, i))) }));
}
function AvatarBadge({ label, size = 30, radius = 9 }) {
    return (_jsx("div", { "aria-hidden": "true", style: {
            width: size,
            height: size,
            borderRadius: radius,
            backgroundColor: C.sunSoft,
            color: C.sunInk,
            display: "grid",
            placeItems: "center",
            fontSize: Math.max(10, Math.round(size * 0.42)),
            fontWeight: 700,
            flexShrink: 0,
        }, children: label.slice(0, 1).toUpperCase() }));
}
function readDemoQueryFlag() {
    if (typeof window === "undefined")
        return false;
    try {
        return new URLSearchParams(window.location.search).get("demo") === "1";
    }
    catch {
        return false;
    }
}
/**
 * Desktop Live Browser page: thread/context rail on the left and live viewport card on the right with Take over / Give
 * back, `⌘Esc`, frame polling, tabs, URL bar, file upload forwarding, preview input forwarding, and `?demo=1` booking view.
 */
export function BrowserPage({ browser, http, storage, ui, preview, demo: demoProp, onSendReply, onUploadFile, fetchFrame, onBrowserChange, framePollMs = 3_000, }) {
    const fallbackStorageRef = useRef(null);
    if (!fallbackStorageRef.current)
        fallbackStorageRef.current = createMemoryHostStorage();
    const fallbackUiRef = useRef(null);
    if (!fallbackUiRef.current)
        fallbackUiRef.current = createNoopHostUi();
    const resolvedStorage = storage ?? fallbackStorageRef.current;
    const resolvedUi = ui ?? fallbackUiRef.current;
    const isPreview = preview ?? !http;
    const demo = demoProp ?? readDemoQueryFlag();
    const browserClient = useMemo(() => (http ? createBrowserClient(http) : null), [http]);
    const [tab, setTab] = useState("thread");
    const [wide, setWide] = useState(false);
    const [turnOpen, setTurnOpen] = useState(true);
    const [paused, setPaused] = useState(false);
    const [reply, setReply] = useState("");
    const agentDriverRef = useRef(null);
    const [deviceId] = useState(() => getOrCreateBrowserDevice(resolvedStorage));
    const [info, setInfo] = useState(() => demo ? DEMO_BROWSER : (browser ?? (isPreview ? PREVIEW_BROWSER : EMPTY_BROWSER_INFO)));
    const [session, setSession] = useState(null);
    const [frameUrl, setFrameUrl] = useState(null);
    const [urlInput, setUrlInput] = useState(info.url ?? "");
    const [addressFocused, setAddressFocused] = useState(false);
    const [typeDraft, setTypeDraft] = useState("");
    const [lastForwardedInput, setLastForwardedInput] = useState(null);
    const [problem, setProblem] = useState(null);
    const [showIdleControls, setShowIdleControls] = useState(false);
    const fileInputRef = useRef(null);
    useEffect(() => {
        if (demo)
            return;
        if (browser) {
            setInfo(browser);
            if (!addressFocused)
                setUrlInput(browser.url ?? "");
        }
        else if (!isPreview) {
            setInfo(EMPTY_BROWSER_INFO);
            if (!addressFocused)
                setUrlInput("");
        }
    }, [addressFocused, browser, demo, isPreview]);
    useEffect(() => {
        onBrowserChange?.(info);
    }, [info, onBrowserChange]);
    const isMine = isOwnedByDevice(info, deviceId);
    const isUnclaimed = isHandoffUnclaimed(info);
    const sendInput = useCallback(async (input) => {
        if (!browserClient || isPreview) {
            setInfo((prev) => {
                const reduced = applyLocalBrowserInput(prev, input, agentDriverRef.current);
                agentDriverRef.current = reduced.agentDriver;
                return reduced.info;
            });
            return;
        }
        try {
            const updated = await browserClient.input(input);
            setInfo(updated);
            setProblem(null);
        }
        catch (err) {
            setProblem(err instanceof Error ? err.message : "Browser command failed");
        }
    }, [browserClient, isPreview]);
    useEffect(() => {
        if (isUnclaimed) {
            sendInput({ kind: "takeover", device: deviceId }).catch(() => undefined);
        }
    }, [deviceId, isUnclaimed, sendInput]);
    useEffect(() => {
        if (!browserClient || isPreview)
            return undefined;
        let cancelled = false;
        browserClient
            .session(deviceId)
            .then((res) => {
            if (!cancelled)
                setSession(res);
        })
            .catch(() => {
            if (!cancelled)
                setSession(null);
        });
        return () => {
            cancelled = true;
        };
    }, [browserClient, deviceId, isMine, isPreview]);
    useEffect(() => {
        if (!fetchFrame || isPreview || demo)
            return undefined;
        if (isMine) {
            setFrameUrl((prev) => {
                if (prev)
                    URL.revokeObjectURL(prev);
                return null;
            });
            return undefined;
        }
        let cancelled = false;
        const poll = async () => {
            try {
                const blob = await fetchFrame();
                if (cancelled)
                    return;
                if (!blob) {
                    setFrameUrl((prev) => {
                        if (prev)
                            URL.revokeObjectURL(prev);
                        return null;
                    });
                    return;
                }
                const nextUrl = URL.createObjectURL(blob);
                setFrameUrl((prev) => {
                    if (prev)
                        URL.revokeObjectURL(prev);
                    return nextUrl;
                });
            }
            catch {
                // Retain previous frame during transient failures.
            }
        };
        poll().catch(() => undefined);
        if (framePollMs <= 0)
            return () => {
                cancelled = true;
            };
        const id = setInterval(() => {
            poll().catch(() => undefined);
        }, framePollMs);
        return () => {
            cancelled = true;
            clearInterval(id);
        };
    }, [demo, fetchFrame, framePollMs, isMine, isPreview]);
    useEffect(() => {
        const onKey = (e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === "Escape" && isMine) {
                e.preventDefault();
                sendInput({ kind: "handback" }).catch(() => undefined);
            }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [isMine, sendInput]);
    const handleViewportClick = (e) => {
        if (!isPreview || !isMine)
            return;
        const rect = e.currentTarget.getBoundingClientRect();
        const x = Math.round(((e.clientX - rect.left) / Math.max(1, rect.width)) * 1280);
        const y = Math.round(((e.clientY - rect.top) / Math.max(1, rect.height)) * 800);
        setLastForwardedInput(`Click (${x}, ${y})`);
    };
    const handleViewportWheel = (e) => {
        if (!isPreview || !isMine)
            return;
        setLastForwardedInput(`Scroll (${Math.round(e.deltaX)}, ${Math.round(e.deltaY)})`);
    };
    const handleFileUpload = async (file) => {
        if (!onUploadFile || isPreview) {
            if (!isPreview && !onUploadFile) {
                setProblem("File upload handler is not configured.");
                return;
            }
            setInfo((prev) => ({ ...prev, fileRequest: null }));
            resolvedUi.notify({ title: `Sent "${file.name}" to browser page`, tone: "success" });
            return;
        }
        try {
            const updated = await onUploadFile(file);
            if (updated)
                setInfo(updated);
            resolvedUi.notify({ title: `Uploaded "${file.name}"`, tone: "success" });
        }
        catch (err) {
            setProblem(err instanceof Error ? err.message : "Upload failed");
        }
    };
    const tabs = info.tabs ?? [];
    const secureSessionUrl = session?.url && /^https:\/\//i.test(session.url) ? session.url : null;
    const isIdleEmpty = !demo && !isPreview && !info.connected && !frameUrl && !secureSessionUrl && !isMine && !isUnclaimed && !showIdleControls;
    const activeDriverName = demo && !isMine ? (info.driver ?? "Scout") : info.driver && info.driver !== "You" ? info.driver : null;
    const statusCopy = isMine
        ? "You're driving"
        : isUnclaimed
            ? `${activeDriverName ?? "Your teammate"} asked you to take over`
            : info.control === "owner"
                ? "Driving on your other device"
                : activeDriverName
                    ? `${activeDriverName} is driving`
                    : "Watching";
    const { host, path, secure } = splitUrl(info.url ?? "");
    const needsYou = !isMine && (isUnclaimed || Boolean(info.handoff));
    const takeOver = () => {
        sendInput({ kind: "takeover", device: deviceId }).catch(() => undefined);
    };
    const giveBack = () => {
        sendInput({ kind: "handback" }).catch(() => undefined);
    };
    const sendReply = () => {
        const text = reply.trim();
        if (!text)
            return;
        if (demo || isPreview || !onSendReply) {
            setReply("");
            resolvedUi.notify({ title: `Sent to ${activeDriverName ?? "your teammate"}`, tone: "success" });
            return;
        }
        onSendReply(text, activeDriverName)
            .then((ok) => {
            if (ok)
                setReply("");
            resolvedUi.notify({
                title: ok ? `Sent to ${activeDriverName ?? "your teammate"}` : "Couldn't send that",
                tone: ok ? "success" : "danger",
            });
        })
            .catch(() => resolvedUi.notify({ title: "Couldn't send that", tone: "danger" }));
    };
    const openExternalUrl = (target) => {
        resolvedUi.openExternal(target).catch(() => undefined);
    };
    const header = (_jsxs("header", { "data-testid": "browser-header", style: S.header, children: [_jsxs("div", { style: { display: "flex", alignItems: "baseline", gap: SPACING.sm, minWidth: 0 }, children: [_jsx("h1", { style: { margin: 0, fontSize: TYPOGRAPHY.title.fontSize, fontWeight: 600, color: C.text }, children: demo ? (info.driver ?? "Scout") : (activeDriverName ?? "Browser") }), (demo || info.title) && (_jsx("span", { style: {
                            fontSize: TYPOGRAPHY.caption.fontSize + 1,
                            color: C.textMuted,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                        }, children: demo ? `· ${DEMO_BROWSER_THREAD.subtitle}` : `· ${info.title}` }))] }), !isIdleEmpty && (_jsx("div", { role: "tablist", "aria-label": "Browser view", "data-testid": "browser-view", style: {
                    display: "inline-flex",
                    padding: 3,
                    borderRadius: RADII.full,
                    border: `1px solid ${C.borderLight}`,
                    backgroundColor: C.raised,
                    gap: 2,
                }, children: ["thread", "context"].map((id) => {
                    const active = tab === id;
                    return (_jsx("button", { type: "button", role: "tab", "aria-selected": active, onClick: () => setTab(id), style: {
                            border: "none",
                            borderRadius: RADII.full,
                            padding: "4px 12px",
                            backgroundColor: active ? C.surface : "transparent",
                            color: active ? C.text : C.textMuted,
                            fontSize: TYPOGRAPHY.caption.fontSize + 1,
                            fontWeight: active ? 600 : 500,
                            cursor: "pointer",
                        }, children: id === "thread" ? "Thread" : "Context" }, id));
                }) }))] }));
    if (isIdleEmpty) {
        return (_jsxs("div", { "data-testid": "browser-page", style: S.page, children: [header, _jsxs("div", { "data-testid": "browser-idle-state", style: {
                        flex: "1 1 0%",
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: SPACING.lg,
                        padding: "48px 24px",
                        textAlign: "center",
                    }, children: [_jsx("div", { style: {
                                width: 48,
                                height: 48,
                                borderRadius: RADII.full,
                                border: `1px solid ${C.borderLight}`,
                                backgroundColor: C.raised,
                                display: "grid",
                                placeItems: "center",
                                color: C.text,
                            }, children: _jsx(BrowserIcon, { name: "globe", size: 20 }) }), _jsxs("div", { style: { maxWidth: 420, display: "flex", flexDirection: "column", gap: 6 }, children: [_jsx("h2", { style: { margin: 0, fontSize: TYPOGRAPHY.title.fontSize, fontWeight: 600, color: C.text }, children: "No browser session yet" }), _jsx("p", { style: { margin: 0, fontSize: TYPOGRAPHY.body.fontSize, color: C.textMuted, lineHeight: 1.55 }, children: "Start a live browser when you want a teammate to browse alongside you, or to hand a page over for you to drive." })] }), problem && _jsx("div", { style: S.problem, children: problem }), _jsxs("div", { style: { display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "center", gap: SPACING.sm }, children: [_jsxs("button", { type: "button", "data-testid": "browser-start-session-btn", style: S.button("ink"), onClick: takeOver, children: [_jsx(BrowserIcon, { name: "play", size: 13 }), "Start browser session"] }), _jsx("button", { type: "button", style: S.button("quiet"), onClick: () => setShowIdleControls(true), children: "Show controls" })] })] })] }));
    }
    const threadPanel = (_jsxs(_Fragment, { children: [demo ? (_jsxs(_Fragment, { children: [_jsx("div", { style: {
                            alignSelf: "flex-end",
                            maxWidth: 360,
                            padding: "11px 16px",
                            borderRadius: 18,
                            backgroundColor: C.selected,
                            fontSize: TYPOGRAPHY.body.fontSize,
                            lineHeight: 1.5,
                        }, children: DEMO_BROWSER_THREAD.ask }), _jsxs("div", { style: { display: "flex", gap: 13 }, children: [_jsx(AvatarBadge, { label: "Scout", size: 30, radius: 9 }), _jsxs("div", { style: { flex: "1 1 0%", minWidth: 0 }, children: [_jsxs("div", { style: { display: "flex", alignItems: "baseline", gap: SPACING.sm, fontSize: TYPOGRAPHY.body.fontSize, fontWeight: 600 }, children: [_jsx("span", { children: info.driver === "You" ? (agentDriverRef.current ?? "Scout") : (info.driver ?? "Scout") }), _jsx("span", { style: { fontWeight: 400, fontSize: TYPOGRAPHY.caption.fontSize + 1, color: C.textFaint }, children: DEMO_BROWSER_THREAD.who })] }), _jsx("p", { style: { margin: "2px 0 0", fontSize: TYPOGRAPHY.body.fontSize, lineHeight: 1.55 }, children: _jsx(Bolded, { text: DEMO_BROWSER_THREAD.reply }) }), _jsx("div", { role: "list", "aria-label": "Steps", style: {
                                            marginTop: 10,
                                            padding: "10px 14px",
                                            border: `1px solid ${C.borderLight}`,
                                            borderRadius: 18,
                                            backgroundColor: C.surface,
                                        }, children: DEMO_BROWSER_THREAD.steps.map((step) => (_jsxs("div", { role: "listitem", style: { display: "flex", alignItems: "center", gap: 10, height: 28, fontSize: TYPOGRAPHY.body.fontSize }, children: [_jsx("span", { "aria-hidden": "true", style: {
                                                        width: 16,
                                                        height: 16,
                                                        borderRadius: 5,
                                                        border: step.state === "now"
                                                            ? `2px solid ${C.success}`
                                                            : step.state === "done"
                                                                ? `1.5px solid ${C.cta}`
                                                                : `1.5px solid ${C.borderHeavy}`,
                                                        backgroundColor: step.state === "done" ? C.cta : C.surface,
                                                        color: C.ctaFg,
                                                        display: "grid",
                                                        placeItems: "center",
                                                        flexShrink: 0,
                                                    }, children: step.state === "done" && _jsx(BrowserIcon, { name: "check", size: 10 }) }), _jsx("span", { style: { color: step.state === "needs" ? C.textMuted : C.text }, children: step.text }), step.state === "now" && (_jsx("em", { style: { marginLeft: "auto", fontStyle: "normal", fontSize: TYPOGRAPHY.caption.fontSize, color: C.textFaint }, children: "now" })), step.state === "needs" && (_jsxs("em", { style: { ...S.tag, marginLeft: "auto", fontStyle: "normal" }, children: [_jsx("i", { "aria-hidden": "true", style: { width: 7, height: 7, borderRadius: RADII.full, backgroundColor: C.sun } }), "needs you"] }))] }, step.text))) })] })] }), turnOpen && !isMine && (_jsxs("div", { style: S.turnCard, "data-testid": "browser-your-turn", children: [_jsxs("span", { style: S.tag, children: [_jsx("i", { "aria-hidden": "true", style: { width: 7, height: 7, borderRadius: RADII.full, backgroundColor: C.sun } }), DEMO_BROWSER_THREAD.turn.tag] }), _jsx("div", { style: { fontSize: TYPOGRAPHY.title.fontSize - 1, fontWeight: 600, marginTop: 4 }, children: DEMO_BROWSER_THREAD.turn.title }), _jsx("p", { style: { margin: "2px 0 0", fontSize: TYPOGRAPHY.caption.fontSize + 1, color: C.textMuted }, children: DEMO_BROWSER_THREAD.turn.body }), _jsxs("div", { style: { display: "flex", gap: SPACING.sm, marginTop: SPACING.md }, children: [_jsxs("button", { type: "button", style: S.button("sun"), onClick: takeOver, children: [_jsx(BrowserIcon, { name: "pointer-click", size: 13 }), "Take over"] }), _jsx("button", { type: "button", style: S.button("default"), onClick: () => setTurnOpen(false), children: "Not now" })] })] }))] })) : (_jsxs(_Fragment, { children: [_jsxs("div", { style: { display: "flex", gap: 13 }, children: [activeDriverName ? _jsx(AvatarBadge, { label: activeDriverName, size: 30, radius: 9 }) : _jsx(BrowserIcon, { name: "globe", size: 20 }), _jsxs("div", { style: { flex: "1 1 0%", minWidth: 0 }, children: [_jsxs("div", { style: { display: "flex", alignItems: "baseline", gap: SPACING.sm, fontSize: TYPOGRAPHY.body.fontSize, fontWeight: 600 }, children: [_jsx("span", { children: statusCopy }), info.task ? (_jsxs("span", { style: { fontWeight: 400, fontSize: TYPOGRAPHY.caption.fontSize + 1, color: C.textFaint }, children: ["Task ", info.task] })) : null] }), _jsx("p", { style: { margin: "2px 0 0", fontSize: TYPOGRAPHY.body.fontSize, color: C.textMuted }, children: info.title || info.url || "Nothing open yet" })] })] }), needsYou && turnOpen && (_jsxs("div", { style: S.turnCard, "data-testid": "browser-your-turn", children: [_jsxs("span", { style: S.tag, children: [_jsx("i", { "aria-hidden": "true", style: { width: 7, height: 7, borderRadius: RADII.full, backgroundColor: C.sun } }), "Your turn"] }), _jsx("div", { style: { fontSize: TYPOGRAPHY.title.fontSize - 1, fontWeight: 600, marginTop: 4 }, children: info.handoff || `${activeDriverName ?? "Your teammate"} needs you on this page.` }), _jsxs("p", { style: { margin: "2px 0 0", fontSize: TYPOGRAPHY.caption.fontSize + 1, color: C.textMuted }, children: ["Take over to do it. ", activeDriverName ?? "Your teammate", " waits, then picks up right where you left off."] }), _jsxs("div", { style: { display: "flex", gap: SPACING.sm, marginTop: SPACING.md }, children: [_jsxs("button", { type: "button", style: S.button("sun"), onClick: takeOver, children: [_jsx(BrowserIcon, { name: "pointer-click", size: 13 }), "Take over"] }), _jsx("button", { type: "button", style: S.button("default"), onClick: () => setTurnOpen(false), children: "Not now" })] })] })), isMine && (_jsxs("div", { style: S.turnCard, children: [_jsx("div", { style: { fontSize: TYPOGRAPHY.title.fontSize - 1, fontWeight: 600 }, children: "You\u2019re driving" }), _jsxs("p", { style: { margin: "2px 0 0", fontSize: TYPOGRAPHY.caption.fontSize + 1, color: C.textMuted }, children: [info.handoff ? `Ask: ${info.handoff}. ` : "", "Give back when you\u2019re done (\u2318Esc), and your teammate picks up from here."] })] }))] })), info.fileRequest && (_jsxs("div", { style: S.turnCard, "data-testid": "browser-file-request", children: [_jsxs("span", { style: S.tag, children: [_jsx("i", { "aria-hidden": "true", style: { width: 7, height: 7, borderRadius: RADII.full, backgroundColor: C.sun } }), "The page wants a file"] }), _jsx("input", { ref: fileInputRef, type: "file", style: { display: "none" }, onChange: (e) => {
                            const file = e.target.files?.[0];
                            if (file)
                                handleFileUpload(file).catch(() => undefined);
                        } }), _jsx("div", { style: { display: "flex", gap: SPACING.sm, marginTop: SPACING.md }, children: _jsx("button", { type: "button", style: S.button("default"), onClick: () => fileInputRef.current?.click(), children: "Choose\u2026" }) })] })), problem && (_jsxs("div", { style: S.problem, role: "alert", children: [_jsx(BrowserIcon, { name: "alert", size: 14 }), _jsx("span", { children: problem })] })), _jsxs("form", { onSubmit: (e) => {
                    e.preventDefault();
                    sendReply();
                }, style: {
                    marginTop: "auto",
                    border: `1px solid ${C.border}`,
                    borderRadius: 20,
                    backgroundColor: C.surface,
                    boxShadow: "0 4px 16px rgba(0, 0, 0, 0.05)",
                    padding: "12px 12px 8px 16px",
                }, children: [_jsx("textarea", { rows: 1, "aria-label": `Reply to ${activeDriverName ?? "your teammate"}`, placeholder: `Reply to ${activeDriverName ?? "your teammate"}…`, value: reply, onChange: (e) => setReply(e.target.value), onKeyDown: (e) => {
                            if (e.key === "Enter" && !e.shiftKey) {
                                e.preventDefault();
                                sendReply();
                            }
                        }, style: {
                            width: "100%",
                            resize: "none",
                            border: "none",
                            outline: "none",
                            backgroundColor: "transparent",
                            color: C.text,
                            fontFamily: "inherit",
                            fontSize: TYPOGRAPHY.body.fontSize,
                        } }), _jsxs("div", { style: { display: "flex", alignItems: "center", gap: 2, marginTop: 6 }, children: [_jsx("button", { type: "button", style: { ...S.iconBtn, opacity: 0.45, cursor: "default" }, "aria-label": "Attach", disabled: true, children: _jsx(BrowserIcon, { name: "plus", size: 15 }) }), _jsx("button", { type: "submit", style: {
                                    ...S.iconBtn,
                                    marginLeft: "auto",
                                    backgroundColor: C.selected,
                                    opacity: reply.trim() ? 1 : 0.45,
                                }, "aria-label": "Send reply", disabled: !reply.trim(), children: _jsx(BrowserIcon, { name: "arrow-up", size: 15 }) })] })] })] }));
    const contextPanel = (_jsxs("div", { style: { display: "flex", flexDirection: "column", gap: SPACING.lg }, "data-testid": "browser-context", children: [_jsxs("section", { children: [_jsx("div", { style: S.label, children: "This page" }), _jsxs("div", { style: { marginTop: SPACING.sm }, children: [_jsxs("div", { style: S.ctxRow, children: [_jsx(BrowserIcon, { name: secure ? "lock" : "globe", size: 14 }), _jsx("span", { style: { minWidth: 0, flex: "1 1 0%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }, children: info.title || "Untitled" })] }), _jsx("div", { style: { ...S.ctxRow, color: C.textFaint, borderBottom: "none" }, children: _jsx("span", { style: {
                                        minWidth: 0,
                                        flex: "1 1 0%",
                                        overflow: "hidden",
                                        textOverflow: "ellipsis",
                                        whiteSpace: "nowrap",
                                        fontFamily: "monospace",
                                        fontSize: TYPOGRAPHY.micro.fontSize,
                                    }, children: info.url || "about:blank" }) })] })] }), _jsxs("section", { "aria-label": "Browser tabs", children: [_jsx("div", { style: S.label, children: "Tabs" }), _jsxs("div", { style: { marginTop: SPACING.sm }, children: [tabs.map((t) => (_jsxs("div", { style: S.ctxRow, children: [_jsx("button", { type: "button", disabled: !isMine, "aria-current": t.active ? "page" : undefined, onClick: () => {
                                            sendInput({ kind: "tab", id: t.id }).catch(() => undefined);
                                        }, style: {
                                            minWidth: 0,
                                            flex: "1 1 0%",
                                            overflow: "hidden",
                                            textOverflow: "ellipsis",
                                            whiteSpace: "nowrap",
                                            textAlign: "left",
                                            border: "none",
                                            backgroundColor: "transparent",
                                            color: C.text,
                                            fontWeight: t.active ? 600 : 400,
                                            cursor: isMine ? "pointer" : "default",
                                            padding: 0,
                                        }, children: t.title || t.url }), isMine && tabs.length > 1 && (_jsx("button", { type: "button", style: S.iconBtn, "aria-label": `Close ${t.title || "tab"}`, onClick: () => {
                                            sendInput({ kind: "closetab", id: t.id }).catch(() => undefined);
                                        }, children: _jsx(BrowserIcon, { name: "x", size: 14 }) }))] }, t.id))), _jsx("div", { style: { ...S.ctxRow, borderBottom: "none" }, children: _jsxs("button", { type: "button", disabled: !isMine, style: { ...S.button("quiet"), opacity: isMine ? 1 : 0.45 }, onClick: () => {
                                        sendInput({ kind: "newtab" }).catch(() => undefined);
                                    }, children: [_jsx(BrowserIcon, { name: "plus", size: 14 }), "New tab"] }) })] })] }), _jsxs("section", { "aria-label": "Browser options", children: [_jsx("div", { style: S.label, children: "Options" }), _jsxs("div", { style: { marginTop: SPACING.sm }, children: [_jsxs("div", { style: S.ctxRow, children: [_jsx("span", { style: { flex: "1 1 0%" }, children: "Show Chrome controls" }), _jsx("button", { type: "button", role: "switch", "aria-checked": Boolean(info.chromeUI), "aria-label": "Show Chrome controls", disabled: !isMine, onClick: () => {
                                            sendInput({ kind: "chrome", show: !info.chromeUI }).catch(() => undefined);
                                        }, style: {
                                            width: 36,
                                            height: 20,
                                            borderRadius: RADII.full,
                                            border: `1px solid ${info.chromeUI ? C.cta : C.border}`,
                                            backgroundColor: info.chromeUI ? C.cta : C.raised,
                                            position: "relative",
                                            cursor: isMine ? "pointer" : "default",
                                            opacity: isMine ? 1 : 0.45,
                                            padding: 0,
                                        }, children: _jsx("span", { style: {
                                                position: "absolute",
                                                top: 2,
                                                left: info.chromeUI ? 18 : 2,
                                                width: 14,
                                                height: 14,
                                                borderRadius: RADII.full,
                                                backgroundColor: info.chromeUI ? C.ctaFg : C.surface,
                                                transition: `left ${TRANSITION}`,
                                            } }) })] }), _jsxs("div", { style: { ...S.ctxRow, borderBottom: "none" }, children: [_jsx("span", { style: { flex: "1 1 0%" }, children: "Open the live view in your browser" }), _jsxs("button", { type: "button", disabled: !secureSessionUrl && !session?.url, style: { ...S.button("default"), opacity: secureSessionUrl || session?.url ? 1 : 0.45 }, onClick: () => {
                                            const target = secureSessionUrl ?? session?.url;
                                            if (target)
                                                openExternalUrl(target);
                                        }, children: [_jsx(BrowserIcon, { name: "external-link", size: 13 }), "Open"] })] })] })] })] }));
    return (_jsxs("div", { "data-testid": "browser-page", style: S.page, children: [header, _jsxs("div", { style: { flex: "1 1 0%", minHeight: 0, display: "flex" }, children: [!wide && (_jsx("div", { style: {
                            width: 452,
                            flexShrink: 0,
                            borderRight: `1px solid ${C.borderLight}`,
                            display: "flex",
                            flexDirection: "column",
                            gap: SPACING.lg,
                            padding: "20px 22px 16px",
                            overflowY: "auto",
                            backgroundColor: C.bg,
                        }, children: tab === "thread" ? threadPanel : contextPanel })), _jsx("div", { style: { flex: "1 1 0%", minWidth: 0, display: "flex", padding: "18px 22px 18px 20px", backgroundColor: C.bgSecondary }, children: _jsxs("section", { "aria-label": "Live browser", "data-testid": "browser-live", style: {
                                flex: "1 1 0%",
                                minWidth: 0,
                                display: "flex",
                                flexDirection: "column",
                                borderRadius: 18,
                                overflow: "hidden",
                                border: `1px solid ${C.border}`,
                                boxShadow: "0 8px 26px rgba(0, 0, 0, 0.08)",
                                backgroundColor: C.surface,
                            }, children: [_jsxs("div", { style: {
                                        height: 52,
                                        flexShrink: 0,
                                        display: "flex",
                                        alignItems: "center",
                                        gap: 10,
                                        padding: "0 10px 0 14px",
                                        borderBottom: `1px solid ${C.borderLight}`,
                                        backgroundColor: C.bgSecondary,
                                    }, children: [_jsxs("span", { style: {
                                                display: "flex",
                                                alignItems: "center",
                                                gap: 6,
                                                fontSize: TYPOGRAPHY.caption.fontSize,
                                                fontWeight: 600,
                                                whiteSpace: "nowrap",
                                            }, children: [_jsx("i", { "aria-hidden": "true", style: {
                                                        width: 8,
                                                        height: 8,
                                                        borderRadius: RADII.full,
                                                        backgroundColor: info.connected && !paused ? C.success : isPreview && !paused ? C.success : C.textFaint,
                                                    } }), paused ? "Paused" : info.connected || isPreview ? "Live" : "Offline"] }), isMine ? (_jsxs("span", { style: { display: "inline-flex", alignItems: "center" }, children: [_jsx("button", { type: "button", style: S.iconBtn, "aria-label": "Back", onClick: () => {
                                                        sendInput({ kind: "back" }).catch(() => undefined);
                                                    }, children: _jsx(BrowserIcon, { name: "arrow-left", size: 14 }) }), _jsx("button", { type: "button", style: S.iconBtn, "aria-label": "Forward", onClick: () => {
                                                        sendInput({ kind: "forward" }).catch(() => undefined);
                                                    }, children: _jsx(BrowserIcon, { name: "arrow-right", size: 14 }) }), _jsx("button", { type: "button", style: S.iconBtn, "aria-label": "Reload", onClick: () => {
                                                        sendInput({ kind: "reload" }).catch(() => undefined);
                                                    }, children: _jsx(BrowserIcon, { name: "refresh", size: 14 }) })] })) : (activeDriverName && _jsx(AvatarBadge, { label: activeDriverName, size: 22, radius: 7 })), _jsxs("form", { onSubmit: (e) => {
                                                e.preventDefault();
                                                if (isMine && urlInput.trim()) {
                                                    sendInput({ kind: "go", url: urlInput.trim() }).catch(() => undefined);
                                                }
                                            }, style: {
                                                flex: "1 1 0%",
                                                minWidth: 0,
                                                height: 32,
                                                borderRadius: RADII.full,
                                                border: `1px solid ${C.border}`,
                                                backgroundColor: C.surface,
                                                display: "flex",
                                                alignItems: "center",
                                                gap: SPACING.sm,
                                                padding: "0 13px",
                                                fontSize: TYPOGRAPHY.caption.fontSize,
                                                color: C.textFaint,
                                            }, children: [_jsx(BrowserIcon, { name: secure ? "lock" : "globe", size: 13 }), isMine ? (_jsx("input", { "aria-label": "Browser address bar", value: addressFocused ? urlInput : (info.url ?? ""), onFocus: () => {
                                                        setAddressFocused(true);
                                                        setUrlInput(info.url === "about:blank" ? "" : (info.url ?? ""));
                                                    }, onBlur: () => setAddressFocused(false), onChange: (e) => setUrlInput(e.target.value), placeholder: "Search or enter website", style: {
                                                        flex: "1 1 0%",
                                                        minWidth: 0,
                                                        border: "none",
                                                        outline: "none",
                                                        backgroundColor: "transparent",
                                                        color: C.text,
                                                        fontFamily: "inherit",
                                                        fontSize: "inherit",
                                                    } })) : (_jsxs(_Fragment, { children: [_jsx("span", { style: { color: C.text, whiteSpace: "nowrap" }, children: host || "about:blank" }), _jsx("span", { style: { marginLeft: -4, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }, children: path })] }))] }), demo && !isMine && (_jsxs("button", { type: "button", style: S.button("default"), "aria-pressed": paused, onClick: () => setPaused((p) => !p), children: [_jsx(BrowserIcon, { name: paused ? "play" : "pause", size: 13 }), paused ? "Resume" : "Pause"] })), isMine ? (_jsxs("button", { type: "button", style: S.button("ink"), "data-testid": "browser-handback-btn", onClick: giveBack, children: [_jsx(BrowserIcon, { name: "undo", size: 13 }), "Give back"] })) : (_jsxs("button", { type: "button", style: S.button("default"), "data-testid": "browser-takeover-btn", onClick: takeOver, children: [_jsx(BrowserIcon, { name: "pointer-click", size: 13 }), "Take over"] })), _jsx("button", { type: "button", style: S.iconBtn, "aria-label": wide ? "Show the thread" : "Expand the live view", "aria-pressed": wide, onClick: () => setWide((w) => !w), children: _jsx(BrowserIcon, { name: wide ? "minimize" : "maximize", size: 14 }) })] }), _jsxs("div", { onClick: handleViewportClick, onWheel: handleViewportWheel, style: {
                                        position: "relative",
                                        flex: "1 1 0%",
                                        minHeight: 0,
                                        display: "flex",
                                        flexDirection: "column",
                                        overflow: "hidden",
                                        backgroundColor: C.bg,
                                    }, children: [demo ? (_jsx(Suspense, { fallback: null, children: _jsx(LazyBrowserDemoPage, {}) })) : secureSessionUrl ? (_jsx("iframe", { title: "Live Remote Browser", src: secureSessionUrl, style: { flex: "1 1 0%", minHeight: 0, width: "100%", border: 0 } })) : frameUrl ? (_jsx("img", { src: frameUrl, alt: "Remote browser frame", style: { flex: "1 1 0%", minHeight: 0, width: "100%", objectFit: "contain" } })) : (_jsxs("div", { style: {
                                                flex: "1 1 0%",
                                                display: "flex",
                                                flexDirection: "column",
                                                alignItems: "center",
                                                justifyContent: "center",
                                                gap: 10,
                                                padding: SPACING.xxl,
                                                textAlign: "center",
                                            }, children: [_jsx(BrowserIcon, { name: "globe", size: 32 }), _jsx("div", { style: { fontSize: TYPOGRAPHY.body.fontSize, fontWeight: 600, color: C.text }, children: info.title }), _jsx("p", { style: { margin: 0, fontSize: TYPOGRAPHY.caption.fontSize, color: C.textMuted, maxWidth: 460 }, children: !info.connected && !isPreview
                                                        ? "No live browser right now. Start a browser task, or Take over to open one."
                                                        : isMine
                                                            ? "You have the browser. Use the address bar and the back, forward and reload buttons above."
                                                            : "The live page shows here as soon as the stream connects." }), session?.url && !secureSessionUrl && (_jsxs("button", { type: "button", style: S.button("default"), onClick: () => openExternalUrl(session.url), children: [_jsx(BrowserIcon, { name: "external-link", size: 13 }), "Open stream URL externally"] }))] })), isPreview && isMine && !demo && (_jsxs("div", { onClick: (e) => e.stopPropagation(), style: {
                                                display: "flex",
                                                flexWrap: "wrap",
                                                alignItems: "center",
                                                gap: SPACING.sm,
                                                padding: `${SPACING.sm}px 14px`,
                                                borderTop: `1px solid ${C.borderLight}`,
                                                backgroundColor: C.bgSecondary,
                                            }, children: [_jsxs("form", { onSubmit: (e) => {
                                                        e.preventDefault();
                                                        if (!typeDraft.trim())
                                                            return;
                                                        setLastForwardedInput(`Typed "${typeDraft.trim()}"`);
                                                        setTypeDraft("");
                                                    }, style: { display: "flex", minWidth: 220, flex: "1 1 0%", alignItems: "center", gap: SPACING.sm }, children: [_jsx("input", { value: typeDraft, onChange: (e) => setTypeDraft(e.target.value), placeholder: "Forward text input to focused remote element\u2026", style: {
                                                                flex: "1 1 0%",
                                                                height: 30,
                                                                padding: `0 ${SPACING.md}px`,
                                                                borderRadius: RADII.md,
                                                                border: `1px solid ${C.border}`,
                                                                backgroundColor: C.surface,
                                                                color: C.text,
                                                                fontSize: TYPOGRAPHY.caption.fontSize + 1,
                                                                outline: "none",
                                                            } }), _jsx("button", { type: "submit", style: { ...S.button("default"), opacity: typeDraft.trim() ? 1 : 0.45 }, disabled: !typeDraft.trim(), children: "Type" })] }), _jsxs("button", { type: "button", style: S.button("quiet"), onClick: () => setLastForwardedInput("Scroll up (-240px)"), children: [_jsx(BrowserIcon, { name: "chevron-up", size: 13 }), "Scroll Up"] }), _jsxs("button", { type: "button", style: S.button("quiet"), onClick: () => setLastForwardedInput("Scroll down (+240px)"), children: [_jsx(BrowserIcon, { name: "chevron-down", size: 13 }), "Scroll Down"] })] }))] }), _jsxs("div", { "data-testid": "browser-status", style: {
                                        height: 44,
                                        flexShrink: 0,
                                        display: "flex",
                                        alignItems: "center",
                                        gap: 10,
                                        padding: `0 ${SPACING.lg}px`,
                                        borderTop: `1px solid ${C.borderLight}`,
                                        backgroundColor: C.bgSecondary,
                                        whiteSpace: "nowrap",
                                    }, children: [_jsxs("span", { style: { display: "inline-flex", alignItems: "center", gap: 6, fontSize: TYPOGRAPHY.caption.fontSize }, children: [!isMine && activeDriverName && _jsx(AvatarBadge, { label: activeDriverName, size: 20, radius: 6 }), _jsx("b", { children: paused ? `${activeDriverName ?? "Your teammate"} is paused` : statusCopy })] }), _jsx("span", { style: {
                                                fontSize: TYPOGRAPHY.caption.fontSize,
                                                color: C.textMuted,
                                                minWidth: 0,
                                                overflow: "hidden",
                                                textOverflow: "ellipsis",
                                            }, children: demo && !isMine ? DEMO_BROWSER_THREAD.footer.step : isMine ? "Give back when done · ⌘Esc" : info.title }), _jsx("span", { style: { flex: "1 1 0%" } }), lastForwardedInput && isMine && (_jsxs("span", { style: {
                                                display: "inline-flex",
                                                alignItems: "center",
                                                gap: 4,
                                                fontSize: TYPOGRAPHY.caption.fontSize,
                                                color: C.textFaint,
                                            }, children: [_jsx(BrowserIcon, { name: "pointer-click", size: 12 }), lastForwardedInput] })), demo && !isMine && (_jsxs("span", { style: S.tag, children: [_jsx("i", { "aria-hidden": "true", style: { width: 7, height: 7, borderRadius: RADII.full, backgroundColor: C.sun } }), DEMO_BROWSER_THREAD.footer.next] })), !demo && needsYou && (_jsxs("span", { style: S.tag, children: [_jsx("i", { "aria-hidden": "true", style: { width: 7, height: 7, borderRadius: RADII.full, backgroundColor: C.sun } }), "Needs you"] }))] })] }) })] })] }));
}
