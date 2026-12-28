import { useCallback, useEffect, useRef, useState } from "react";
import { createScreenSessionClient } from "../api.js";
import { CLOUD_VM_FALLBACK_OFFER_SDP, buildSelkiesOfferSignal } from "../model.js";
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
/** Manages a Selkies WebRTC Live Screen session over `HostHttpClient` or injected transport callbacks. */
export function useLiveScreenSession(http, vmId, active, callbacks) {
    const [status, setStatus] = useState("idle");
    const [session, setSession] = useState(null);
    const [transport, setTransport] = useState("webrtc_selkies");
    const [tokenRedeemed, setTokenRedeemed] = useState(false);
    const [answerReceived, setAnswerReceived] = useState(false);
    const [remoteStream, setRemoteStream] = useState(null);
    const [error, setError] = useState(null);
    const [busy, setBusy] = useState(false);
    const sessionIdRef = useRef(null);
    const viewerIdRef = useRef(null);
    const tokenRef = useRef(null);
    const seqRef = useRef(0);
    const peerRef = useRef(null);
    const callbacksRef = useRef(callbacks);
    callbacksRef.current = callbacks;
    const hasTransport = Boolean(http || (callbacks?.createScreenSession && callbacks.sendScreenSignal));
    const cleanupPeer = useCallback(() => {
        if (peerRef.current) {
            peerRef.current.close();
            peerRef.current = null;
        }
        setRemoteStream(null);
    }, []);
    const closeActive = useCallback(async () => {
        const sid = sessionIdRef.current;
        sessionIdRef.current = null;
        viewerIdRef.current = null;
        tokenRef.current = null;
        seqRef.current = 0;
        cleanupPeer();
        if (sid) {
            try {
                await resolveTransport(http, callbacksRef.current).close(sid);
            }
            catch {
                // Ignore close errors during teardown.
            }
        }
    }, [cleanupPeer, http]);
    useEffect(() => {
        if (!active || !vmId || !hasTransport) {
            setStatus("idle");
            setSession(null);
            setTokenRedeemed(false);
            setAnswerReceived(false);
            setError(null);
            return undefined;
        }
        let canceled = false;
        setStatus("connecting");
        setError(null);
        setTokenRedeemed(false);
        setAnswerReceived(false);
        const start = async () => {
            const api = resolveTransport(http, callbacksRef.current);
            try {
                const created = await api.create({
                    vmId,
                    mode: "interactive",
                    enableWebrtc: true,
                });
                if (canceled) {
                    await api.close(created.session.id).catch(() => undefined);
                    return;
                }
                const viewerId = created.viewerToken.claims.viewerId;
                sessionIdRef.current = created.session.id;
                viewerIdRef.current = viewerId;
                tokenRef.current = created.viewerToken;
                seqRef.current = 1;
                setSession(created.session);
                setTransport(created.transport);
                let offerSdp = CLOUD_VM_FALLBACK_OFFER_SDP;
                if (typeof RTCPeerConnection === "function") {
                    const pc = new RTCPeerConnection();
                    peerRef.current = pc;
                    pc.ontrack = (event) => {
                        if (!canceled && event.streams[0]) {
                            setRemoteStream(event.streams[0]);
                        }
                    };
                    pc.onicecandidate = (event) => {
                        const sid = sessionIdRef.current;
                        const vid = viewerIdRef.current;
                        if (!event.candidate?.candidate || !sid || !vid)
                            return;
                        seqRef.current += 1;
                        resolveTransport(http, callbacksRef.current)
                            .signal(sid, {
                            viewerId: vid,
                            seq: seqRef.current,
                            message: {
                                type: "ice_candidate",
                                candidate: event.candidate.candidate,
                                sdpMid: event.candidate.sdpMid ?? undefined,
                                sdpMlineIndex: event.candidate.sdpMLineIndex ?? undefined,
                            },
                        })
                            .catch(() => undefined);
                    };
                    const offer = await pc.createOffer({ offerToReceiveVideo: true });
                    await pc.setLocalDescription(offer);
                    if (offer.sdp?.startsWith("v=0")) {
                        offerSdp = offer.sdp;
                    }
                }
                const sig = await api.signal(created.session.id, buildSelkiesOfferSignal(viewerId, created.viewerToken, 1, offerSdp));
                if (canceled)
                    return;
                tokenRef.current = null;
                setTokenRedeemed(sig.tokenRedeemed);
                setAnswerReceived(sig.reply?.type === "answer");
                setSession(sig.session);
                setStatus("connected");
            }
            catch (err) {
                if (canceled)
                    return;
                setError(err instanceof Error ? err.message : "Could not open Live Screen");
                setStatus("error");
            }
        };
        start().catch(() => undefined);
        return () => {
            canceled = true;
            closeActive().catch(() => undefined);
        };
    }, [active, closeActive, hasTransport, http, vmId]);
    const takeOver = useCallback(async () => {
        const sid = sessionIdRef.current;
        const vid = viewerIdRef.current;
        if (!sid || !vid)
            return;
        setBusy(true);
        setError(null);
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
    }, [http]);
    const handBack = useCallback(async () => {
        const sid = sessionIdRef.current;
        const vid = viewerIdRef.current;
        if (!sid || !vid)
            return;
        setBusy(true);
        setError(null);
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
    }, [http]);
    const disconnect = useCallback(async () => {
        await closeActive();
        setStatus("disconnected");
    }, [closeActive]);
    return {
        status,
        session,
        controlState: session?.controlState ?? "observing",
        transport,
        tokenRedeemed,
        answerReceived,
        remoteStream,
        error,
        busy,
        takeOver,
        handBack,
        disconnect,
    };
}
