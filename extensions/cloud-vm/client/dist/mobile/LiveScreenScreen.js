import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useCallback, useEffect, useRef, useState } from "react";
import { createScreenSessionClient } from "../api.js";
import { buildSelkiesOfferSignal, formatScreenControlBadge } from "../model.js";
function resolveTransport(http, callbacks) {
    const fallback = http ? createScreenSessionClient(http) : null;
    return {
        create(request) {
            if (callbacks?.createScreenSession)
                return callbacks.createScreenSession(request);
            if (fallback)
                return fallback.createScreenSession(request);
            return Promise.reject(new Error("Live Screen transport is unavailable"));
        },
        signal(sessionId, request) {
            if (callbacks?.sendScreenSignal)
                return callbacks.sendScreenSignal(sessionId, request);
            if (fallback)
                return fallback.sendScreenSignal(sessionId, request);
            return Promise.reject(new Error("Live Screen signaling transport is unavailable"));
        },
        takeover(sessionId, request) {
            if (callbacks?.takeoverScreenSession)
                return callbacks.takeoverScreenSession(sessionId, request);
            if (fallback)
                return fallback.takeoverScreenSession(sessionId, request);
            return Promise.reject(new Error("Live Screen takeover transport is unavailable"));
        },
        handback(sessionId, request) {
            if (callbacks?.handbackScreenSession)
                return callbacks.handbackScreenSession(sessionId, request);
            if (fallback)
                return fallback.handbackScreenSession(sessionId, request);
            return Promise.reject(new Error("Live Screen handback transport is unavailable"));
        },
        close(sessionId) {
            if (callbacks?.closeScreenSession)
                return callbacks.closeScreenSession(sessionId);
            if (fallback)
                return fallback.closeScreenSession(sessionId);
            return Promise.reject(new Error("Live Screen close transport is unavailable"));
        },
    };
}
/** Platform-neutral Mobile Live Screen viewer rendered through injected native UI kit primitives. */
export function LiveScreenScreen({ vmId, hostname, http = null, navigation, ui, createScreenSession, sendScreenSignal, takeoverScreenSession, handbackScreenSession, closeScreenSession, onDisconnect, onError, }) {
    const { View, Text, Card, Chip, Button, Screen, theme } = ui;
    const { colors, radius, spacing } = theme;
    const [status, setStatus] = useState("connecting");
    const [session, setSession] = useState(null);
    const [tokenRedeemed, setTokenRedeemed] = useState(false);
    const [error, setError] = useState(null);
    const [busy, setBusy] = useState(false);
    const sessionIdRef = useRef(null);
    const viewerIdRef = useRef(null);
    const tokenRef = useRef(null);
    const callbacksRef = useRef({
        ...(createScreenSession ? { createScreenSession } : {}),
        ...(sendScreenSignal ? { sendScreenSignal } : {}),
        ...(takeoverScreenSession ? { takeoverScreenSession } : {}),
        ...(handbackScreenSession ? { handbackScreenSession } : {}),
        ...(closeScreenSession ? { closeScreenSession } : {}),
    });
    callbacksRef.current = {
        ...(createScreenSession ? { createScreenSession } : {}),
        ...(sendScreenSignal ? { sendScreenSignal } : {}),
        ...(takeoverScreenSession ? { takeoverScreenSession } : {}),
        ...(handbackScreenSession ? { handbackScreenSession } : {}),
        ...(closeScreenSession ? { closeScreenSession } : {}),
    };
    const onErrorRef = useRef(onError);
    onErrorRef.current = onError;
    const hasTransport = Boolean(http || (createScreenSession && sendScreenSignal));
    const closeActive = useCallback(async () => {
        const sid = sessionIdRef.current;
        sessionIdRef.current = null;
        viewerIdRef.current = null;
        tokenRef.current = null;
        if (sid) {
            await resolveTransport(http, callbacksRef.current)
                .close(sid)
                .catch(() => undefined);
        }
    }, [http]);
    useEffect(() => {
        if (!hasTransport) {
            setStatus("error");
            setError("Unable to connect to Live Screen");
            return undefined;
        }
        let canceled = false;
        const connect = async () => {
            const api = resolveTransport(http, callbacksRef.current);
            try {
                const created = await api.create({ vmId, mode: "interactive", enableWebrtc: true });
                if (canceled) {
                    await api.close(created.session.id).catch(() => undefined);
                    return;
                }
                const viewerId = created.viewerToken.claims.viewerId;
                sessionIdRef.current = created.session.id;
                viewerIdRef.current = viewerId;
                tokenRef.current = created.viewerToken;
                setSession(created.session);
                const sig = await api.signal(created.session.id, buildSelkiesOfferSignal(viewerId, created.viewerToken, 1));
                if (canceled)
                    return;
                tokenRef.current = null;
                setTokenRedeemed(sig.tokenRedeemed);
                setSession(sig.session);
                setStatus("connected");
            }
            catch (err) {
                if (canceled)
                    return;
                setError(err instanceof Error ? err.message : "Unable to connect to Live Screen");
                setStatus("error");
                onErrorRef.current?.("LiveScreenScreen: connect", err);
            }
        };
        connect().catch((err) => {
            onErrorRef.current?.("LiveScreenScreen: connect", err);
        });
        return () => {
            canceled = true;
            closeActive().catch((err) => {
                onErrorRef.current?.("LiveScreenScreen: cleanup", err);
            });
        };
    }, [closeActive, hasTransport, http, vmId]);
    const handleTakeOver = () => {
        const sid = sessionIdRef.current;
        const vid = viewerIdRef.current;
        if (!sid || !vid)
            return;
        setBusy(true);
        setError(null);
        const run = async () => {
            try {
                const res = await resolveTransport(http, callbacksRef.current).takeover(sid, {
                    viewerId: vid,
                    ...(tokenRef.current ? { viewerToken: tokenRef.current } : {}),
                });
                tokenRef.current = null;
                setSession(res.session);
            }
            catch (err) {
                setError(err instanceof Error ? err.message : "Could not take over control");
            }
            finally {
                setBusy(false);
            }
        };
        run().catch((err) => {
            onErrorRef.current?.("LiveScreenScreen: takeover", err);
        });
    };
    const handleHandBack = () => {
        const sid = sessionIdRef.current;
        const vid = viewerIdRef.current;
        if (!sid || !vid)
            return;
        setBusy(true);
        setError(null);
        const run = async () => {
            try {
                const res = await resolveTransport(http, callbacksRef.current).handback(sid, { viewerId: vid });
                setSession(res.session);
            }
            catch (err) {
                setError(err instanceof Error ? err.message : "Could not hand back control");
            }
            finally {
                setBusy(false);
            }
        };
        run().catch((err) => {
            onErrorRef.current?.("LiveScreenScreen: handback", err);
        });
    };
    const handleDisconnect = () => {
        const run = async () => {
            await closeActive();
            setStatus("disconnected");
            if (onDisconnect)
                onDisconnect();
            else
                navigation?.goBack?.();
        };
        run().catch((err) => {
            onErrorRef.current?.("LiveScreenScreen: disconnect", err);
        });
    };
    const control = formatScreenControlBadge(session?.controlState ?? "observing");
    const ownerInControl = session?.controlState === "owner_in_control";
    return (_jsx(Screen, { scroll: true, children: _jsxs(Card, { testID: "live-screen-screen", children: [_jsx(Text, { variant: "headline", children: hostname ?? vmId }), _jsxs(View, { style: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }, children: [_jsx(Chip, { testID: "live-screen-control-badge", label: control.label, tone: control.tone }), _jsx(Chip, { label: "Zero open ports", tone: "muted", icon: "shield-checkmark-outline" }), tokenRedeemed ? _jsx(Chip, { label: "Single-use token", tone: "done" }) : null] }), _jsxs(View, { style: {
                        minHeight: 220,
                        borderRadius: radius.lg,
                        borderWidth: 1,
                        borderColor: colors.border,
                        backgroundColor: colors.background,
                        alignItems: "center",
                        justifyContent: "center",
                        padding: spacing.lg,
                        gap: spacing.xs,
                    }, children: [_jsx(Text, { variant: "callout", tone: "secondary", children: status === "connecting"
                                ? "Establishing Selkies signaling handshake…"
                                : status === "connected"
                                    ? `Connected · ${session?.displayBind ?? "127.0.0.1:8080"}`
                                    : status === "error"
                                        ? "Live Screen unavailable"
                                        : "Disconnected" }), error ? (_jsx(Text, { variant: "footnote", tone: "danger", children: error })) : null] }), _jsxs(View, { style: { gap: spacing.sm }, children: [!ownerInControl ? (_jsx(Button, { testID: "live-screen-takeover-btn", label: "Take over", icon: "hand-left-outline", disabled: busy || status !== "connected", onPress: handleTakeOver, block: true })) : (_jsx(Button, { testID: "live-screen-handback-btn", label: "Hand back", icon: "arrow-undo-outline", variant: "secondary", disabled: busy || status !== "connected", onPress: handleHandBack, block: true })), _jsx(Button, { testID: "live-screen-disconnect-btn", label: "Disconnect", icon: "close-circle-outline", variant: "plain", onPress: handleDisconnect, block: true })] })] }) }));
}
