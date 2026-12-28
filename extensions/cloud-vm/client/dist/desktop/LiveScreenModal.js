import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useCallback, useEffect, useId, useRef } from "react";
import { formatScreenControlBadge } from "../model.js";
import { CloudVmIcon } from "./icons.js";
import { DESKTOP_TOKENS, badgeColorsForTone } from "./theme.js";
import { useLiveScreenSession } from "./useLiveScreenSession.js";
function pillStyle(bg, fg, border) {
    return {
        display: "inline-flex",
        alignItems: "center",
        gap: DESKTOP_TOKENS.spaceXs,
        padding: "2px 8px",
        borderRadius: DESKTOP_TOKENS.radiusPill,
        border: `1px solid ${border}`,
        background: bg,
        color: fg,
        fontSize: DESKTOP_TOKENS.fontMicro,
        fontWeight: 500,
        lineHeight: "16px",
        whiteSpace: "nowrap",
    };
}
function actionButtonStyle(variant, disabled) {
    const palette = variant === "primary"
        ? { bg: DESKTOP_TOKENS.cta, fg: DESKTOP_TOKENS.ctaFg, border: "transparent" }
        : variant === "danger"
            ? { bg: DESKTOP_TOKENS.dangerSoft, fg: DESKTOP_TOKENS.dangerText, border: DESKTOP_TOKENS.danger }
            : { bg: DESKTOP_TOKENS.cardBg, fg: DESKTOP_TOKENS.text, border: DESKTOP_TOKENS.border };
    return {
        display: "inline-flex",
        alignItems: "center",
        gap: "6px",
        height: "30px",
        padding: "0 10px",
        borderRadius: DESKTOP_TOKENS.radiusMd,
        border: `1px solid ${palette.border}`,
        background: palette.bg,
        color: palette.fg,
        fontSize: DESKTOP_TOKENS.fontCaption,
        fontWeight: 500,
        cursor: disabled ? "not-allowed" : "pointer",
        opacity: disabled ? 0.55 : 1,
        transition: `opacity ${DESKTOP_TOKENS.transitionFast}`,
    };
}
/** Pure React DOM modal for encrypted Selkies WebRTC Live Screen viewing and control arbitration. */
export function LiveScreenModal({ open, vm, http = null, onOpenChange, createScreenSession, sendScreenSignal, takeoverScreenSession, handbackScreenSession, closeScreenSession, }) {
    const titleId = useId();
    const descId = useId();
    const videoRef = useRef(null);
    const screen = useLiveScreenSession(http, vm?.id ?? null, open && vm !== null, {
        ...(createScreenSession ? { createScreenSession } : {}),
        ...(sendScreenSignal ? { sendScreenSignal } : {}),
        ...(takeoverScreenSession ? { takeoverScreenSession } : {}),
        ...(handbackScreenSession ? { handbackScreenSession } : {}),
        ...(closeScreenSession ? { closeScreenSession } : {}),
    });
    const control = formatScreenControlBadge(screen.controlState);
    const controlColors = badgeColorsForTone(control.tone);
    const neutralColors = badgeColorsForTone("muted");
    const successColors = badgeColorsForTone("done");
    const ownerInControl = screen.controlState === "owner_in_control";
    useEffect(() => {
        if (videoRef.current && screen.remoteStream) {
            videoRef.current.srcObject = screen.remoteStream;
        }
    }, [screen.remoteStream]);
    const { disconnect } = screen;
    const handleDisconnect = useCallback(async () => {
        await disconnect();
        onOpenChange(false);
    }, [disconnect, onOpenChange]);
    useEffect(() => {
        if (!open || typeof window === "undefined")
            return undefined;
        const onKeyDown = (event) => {
            if (event.key === "Escape") {
                event.preventDefault();
                handleDisconnect().catch(() => undefined);
            }
        };
        window.addEventListener("keydown", onKeyDown);
        return () => {
            window.removeEventListener("keydown", onKeyDown);
        };
    }, [handleDisconnect, open]);
    if (!open)
        return null;
    return (_jsx("div", { style: {
            position: "fixed",
            inset: 0,
            zIndex: 50,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: DESKTOP_TOKENS.spaceLg,
            background: DESKTOP_TOKENS.scrim,
        }, onClick: (event) => {
            if (event.target === event.currentTarget) {
                handleDisconnect().catch(() => undefined);
            }
        }, children: _jsxs("div", { role: "dialog", "aria-modal": "true", "aria-labelledby": titleId, "aria-describedby": descId, style: {
                width: "100%",
                maxWidth: "760px",
                maxHeight: "calc(100vh - 32px)",
                overflowY: "auto",
                borderRadius: DESKTOP_TOKENS.radiusLg,
                border: `1px solid ${DESKTOP_TOKENS.border}`,
                background: DESKTOP_TOKENS.cardBg,
                color: DESKTOP_TOKENS.text,
                padding: DESKTOP_TOKENS.spaceLg,
                boxShadow: "0 20px 48px rgba(0, 0, 0, 0.24)",
            }, children: [_jsxs("div", { style: {
                        display: "flex",
                        alignItems: "flex-start",
                        justifyContent: "space-between",
                        gap: DESKTOP_TOKENS.spaceMd,
                        marginBottom: DESKTOP_TOKENS.spaceMd,
                    }, children: [_jsxs("div", { style: { minWidth: 0 }, children: [_jsx("h2", { id: titleId, style: {
                                        margin: 0,
                                        fontSize: DESKTOP_TOKENS.fontTitle,
                                        fontWeight: 600,
                                        color: DESKTOP_TOKENS.text,
                                    }, children: vm ? `Live Screen · ${vm.hostname}` : "Live Screen" }), _jsx("p", { id: descId, style: {
                                        margin: `${DESKTOP_TOKENS.spaceXs} 0 0`,
                                        fontSize: DESKTOP_TOKENS.fontCaption,
                                        lineHeight: DESKTOP_TOKENS.lineCaption,
                                        color: DESKTOP_TOKENS.textMuted,
                                    }, children: "Encrypted Selkies WebRTC stream bound to loopback or Unix socket with single-use viewer token authentication." })] }), _jsx("button", { type: "button", "aria-label": "Close", onClick: () => {
                                handleDisconnect().catch(() => undefined);
                            }, style: {
                                display: "inline-flex",
                                alignItems: "center",
                                justifyContent: "center",
                                width: 28,
                                height: 28,
                                borderRadius: DESKTOP_TOKENS.radiusSm,
                                border: "none",
                                background: "transparent",
                                color: DESKTOP_TOKENS.textMuted,
                                cursor: "pointer",
                            }, children: _jsx(CloudVmIcon, { name: "x", size: 16 }) })] }), _jsxs("div", { "data-testid": "live-screen-modal", style: { display: "flex", flexDirection: "column", gap: DESKTOP_TOKENS.spaceMd }, children: [_jsxs("div", { style: {
                                display: "flex",
                                flexWrap: "wrap",
                                alignItems: "center",
                                justifyContent: "space-between",
                                gap: DESKTOP_TOKENS.spaceSm,
                            }, children: [_jsxs("div", { style: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: DESKTOP_TOKENS.spaceSm }, children: [_jsxs("span", { "data-testid": "live-screen-control-badge", style: pillStyle(controlColors.bg, controlColors.fg, controlColors.border), children: [_jsx("span", { "aria-hidden": "true", style: {
                                                        width: 6,
                                                        height: 6,
                                                        borderRadius: DESKTOP_TOKENS.radiusPill,
                                                        background: controlColors.dot,
                                                        flexShrink: 0,
                                                    } }), _jsx("span", { children: control.label })] }), _jsx("span", { style: pillStyle(neutralColors.bg, neutralColors.fg, neutralColors.border), children: "Zero open ports" }), screen.tokenRedeemed && (_jsx("span", { style: pillStyle(successColors.bg, successColors.fg, successColors.border), children: "Single-use token redeemed" })), screen.answerReceived && (_jsx("span", { style: pillStyle(neutralColors.bg, neutralColors.fg, neutralColors.border), children: "WebRTC signaled" }))] }), _jsx("span", { style: {
                                        fontFamily: DESKTOP_TOKENS.monoFont,
                                        fontSize: DESKTOP_TOKENS.fontCaption,
                                        color: DESKTOP_TOKENS.textMuted,
                                    }, children: screen.session?.displayBind ?? vm?.displayBind ?? "127.0.0.1:8080" })] }), _jsxs("div", { style: {
                                position: "relative",
                                display: "flex",
                                minHeight: 280,
                                alignItems: "center",
                                justifyContent: "center",
                                overflow: "hidden",
                                borderRadius: DESKTOP_TOKENS.radiusLg,
                                border: `1px solid ${DESKTOP_TOKENS.borderSubtle}`,
                                background: DESKTOP_TOKENS.bg,
                            }, children: [_jsx("video", { ref: videoRef, autoPlay: true, playsInline: true, muted: true, style: { width: "100%", height: "100%", objectFit: "contain" } }), !screen.remoteStream && (_jsxs("div", { style: {
                                        position: "absolute",
                                        inset: 0,
                                        display: "flex",
                                        flexDirection: "column",
                                        alignItems: "center",
                                        justifyContent: "center",
                                        gap: DESKTOP_TOKENS.spaceSm,
                                        padding: `0 ${DESKTOP_TOKENS.spaceXl}`,
                                        textAlign: "center",
                                    }, children: [_jsx(CloudVmIcon, { name: "monitor", size: 28, style: { color: DESKTOP_TOKENS.textMuted } }), _jsx("p", { style: {
                                                margin: 0,
                                                fontSize: DESKTOP_TOKENS.fontBody,
                                                fontWeight: 500,
                                                color: DESKTOP_TOKENS.text,
                                            }, children: screen.status === "connecting"
                                                ? "Establishing Selkies signaling handshake…"
                                                : screen.status === "connected"
                                                    ? "Connected via Selkies WebRTC"
                                                    : screen.status === "error"
                                                        ? "Live Screen unavailable"
                                                        : "Disconnected" }), _jsx("p", { style: {
                                                margin: 0,
                                                fontSize: DESKTOP_TOKENS.fontCaption,
                                                color: DESKTOP_TOKENS.textMuted,
                                            }, children: screen.error ??
                                                (screen.status === "connected"
                                                    ? "Take over anytime to preempt agent input immediately."
                                                    : "Waiting for display sidecar stream.") })] }))] }), _jsxs("div", { style: {
                                display: "flex",
                                flexWrap: "wrap",
                                alignItems: "center",
                                justifyContent: "space-between",
                                gap: DESKTOP_TOKENS.spaceSm,
                                paddingTop: DESKTOP_TOKENS.spaceXs,
                            }, children: [_jsx("div", { style: { display: "flex", alignItems: "center", gap: DESKTOP_TOKENS.spaceSm }, children: !ownerInControl ? (_jsxs("button", { type: "button", "data-testid": "live-screen-takeover-btn", disabled: screen.busy || screen.status !== "connected", style: actionButtonStyle("primary", screen.busy || screen.status !== "connected"), onClick: () => {
                                            screen.takeOver().catch(() => undefined);
                                        }, children: [_jsx(CloudVmIcon, { name: "hand", size: 14 }), _jsx("span", { children: "Take over" })] })) : (_jsxs("button", { type: "button", "data-testid": "live-screen-handback-btn", disabled: screen.busy || screen.status !== "connected", style: actionButtonStyle("secondary", screen.busy || screen.status !== "connected"), onClick: () => {
                                            screen.handBack().catch(() => undefined);
                                        }, children: [_jsx(CloudVmIcon, { name: "undo", size: 14 }), _jsx("span", { children: "Hand back" })] })) }), _jsxs("button", { type: "button", "data-testid": "live-screen-disconnect-btn", style: actionButtonStyle("danger", false), onClick: () => {
                                        handleDisconnect().catch(() => undefined);
                                    }, children: [_jsx(CloudVmIcon, { name: "x", size: 14 }), _jsx("span", { children: "Disconnect" })] })] })] })] }) }));
}
