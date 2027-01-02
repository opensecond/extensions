import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { BOT_BODY_GRADIENT_GEOMETRY, BOT_BODY_RADIUS, BOT_CAST, BOT_DOT_RADIUS, BOT_FACE_INK, BOT_FACE_SPARK, BOT_FLOOR_CLIP_RECT, BOT_HAPPY_EYES_PATH, BOT_VIEW_BOX, SPACE_BUN_LEFT_PATH, SPACE_BUN_RIGHT_PATH, advanceThinkingRig, createThinkingRig, formatEyeTransform, formatHairTransform, formatRigTransform, isSpaceBunsStyle, resolveCoreBotIcon, sampleThinkingFrame, setThinkingRigPhase, staticThinkingFrame, } from "../icons/index.js";
import { cn, useAgentsDesktopHost } from "./types.js";
function sanitizeId(raw) {
    return raw.replace(/[^a-zA-Z0-9_-]/g, "") || "lhb";
}
export function hairBotAccent(role) {
    const { disc, deep } = BOT_CAST[role];
    return {
        aura: `color-mix(in srgb, ${disc} 38%, transparent)`,
        auraSoft: `color-mix(in srgb, ${deep} 15%, transparent)`,
        ring: `color-mix(in srgb, ${disc} 40%, transparent)`,
        dot: disc,
        badgeBg: `color-mix(in srgb, ${disc} 16%, transparent)`,
        badgeLine: `color-mix(in srgb, ${deep} 38%, transparent)`,
    };
}
/**
 * Animated official Hair Bot running W12.6 character moves and the J-swap typing dots transition
 * via direct SVG DOM updates (zero React re-renders per frame).
 */
export function LivingHairBot({ role, hairstyle, name, size = 46, orbSize = 46, index = 0, phase, happy = false, still = false, paused = false, reducedMotion: reducedMotionProp, initialMove, showAura = false, className, "data-testid": testId, }) {
    const host = useAgentsDesktopHost();
    const reducedMotion = reducedMotionProp ?? Boolean(host.reducedMotion);
    const uid = sanitizeId(useId());
    const resolved = resolveCoreBotIcon({ role, hairstyle });
    const [bodyTop, bodyMid, bodyBot] = resolved.member.gradients.body;
    const [hairTop, hairBot] = resolved.member.gradients.hair;
    const accent = hairBotAccent(resolved.role);
    const activePhase = phase ?? (happy ? "done" : "thinking");
    const isBuns = isSpaceBunsStyle(resolved.style);
    const [docHidden, setDocHidden] = useState(() => (typeof document !== "undefined" ? document.visibilityState === "hidden" : false));
    const [inView, setInView] = useState(true);
    const hostRef = useRef(null);
    const allRef = useRef(null);
    const rigNodeRef = useRef(null);
    const hairRef = useRef(null);
    const bun1Ref = useRef(null);
    const bun2Ref = useRef(null);
    const leftEyeRef = useRef(null);
    const rightEyeRef = useRef(null);
    const happyRef = useRef(null);
    const dot2Ref = useRef(null);
    const dot3Ref = useRef(null);
    const rigRef = useRef(null);
    const rigKeyRef = useRef("");
    const initialFrame = useMemo(() => staticThinkingFrame(resolved.role, activePhase), [resolved.role, activePhase]);
    const shouldAnimate = !reducedMotion && !still && !paused && !docHidden && inView;
    const staticDots = reducedMotion && activePhase === "typing";
    useEffect(() => {
        if (typeof document === "undefined")
            return undefined;
        const onVisibility = () => setDocHidden(document.visibilityState === "hidden");
        onVisibility();
        document.addEventListener("visibilitychange", onVisibility);
        return () => document.removeEventListener("visibilitychange", onVisibility);
    }, []);
    useEffect(() => {
        const el = hostRef.current;
        if (!el || typeof IntersectionObserver === "undefined")
            return undefined;
        const observer = new IntersectionObserver((entries) => {
            const entry = entries[0];
            if (entry)
                setInView(entry.isIntersecting);
        }, { threshold: 0 });
        observer.observe(el);
        return () => observer.disconnect();
    }, []);
    useEffect(() => {
        const applyFrame = (frame, calmTypingDots) => {
            if (hostRef.current) {
                hostRef.current.setAttribute("data-move", frame.move);
                hostRef.current.setAttribute("data-visual-phase", frame.visualPhase);
            }
            if (allRef.current) {
                if (frame.clipFloor)
                    allRef.current.setAttribute("clip-path", `url(#${uid}-floor)`);
                else
                    allRef.current.removeAttribute("clip-path");
            }
            if (rigNodeRef.current) {
                rigNodeRef.current.setAttribute("transform", formatRigTransform(frame));
                rigNodeRef.current.style.opacity = calmTypingDots ? "0.55" : "1";
            }
            if (hairRef.current) {
                hairRef.current.setAttribute("transform", formatHairTransform(frame));
                hairRef.current.style.opacity = String(frame.hairOpacity);
            }
            if (bun1Ref.current) {
                bun1Ref.current.setAttribute("transform", `translate(${frame.bun1X.toFixed(2)} ${frame.bun1Y.toFixed(2)})`);
            }
            if (bun2Ref.current) {
                bun2Ref.current.setAttribute("transform", `translate(${frame.bun2X.toFixed(2)} ${frame.bun2Y.toFixed(2)})`);
            }
            if (leftEyeRef.current) {
                leftEyeRef.current.setAttribute("transform", formatEyeTransform(frame.leftEye));
                leftEyeRef.current.style.opacity = String(frame.leftEye.opacity);
            }
            if (rightEyeRef.current) {
                rightEyeRef.current.setAttribute("transform", formatEyeTransform(frame.rightEye));
                rightEyeRef.current.style.opacity = String(frame.rightEye.opacity);
            }
            if (happyRef.current) {
                happyRef.current.setAttribute("transform", `translate(${frame.happyTx.toFixed(2)} ${frame.happyTy.toFixed(2)})`);
                happyRef.current.style.opacity = String(frame.happyOpacity);
            }
            if (dot2Ref.current) {
                dot2Ref.current.setAttribute("cx", String(frame.dot2.cx));
                dot2Ref.current.setAttribute("cy", String(frame.dot2.cy));
                dot2Ref.current.setAttribute("r", String(frame.dot2.r));
                dot2Ref.current.style.opacity = calmTypingDots ? "0.78" : "1";
            }
            if (dot3Ref.current) {
                dot3Ref.current.setAttribute("cx", String(frame.dot3.cx));
                dot3Ref.current.setAttribute("cy", String(frame.dot3.cy));
                dot3Ref.current.setAttribute("r", String(frame.dot3.r));
                dot3Ref.current.style.opacity = "1";
            }
        };
        const rigKey = `${resolved.role}:${initialMove ?? ""}:${index}`;
        if (!rigRef.current || rigKeyRef.current !== rigKey) {
            rigKeyRef.current = rigKey;
            rigRef.current = createThinkingRig(resolved.role, {
                phase: activePhase,
                initialMove,
                seed: 17 + index * 97,
            });
        }
        else {
            setThinkingRigPhase(rigRef.current, activePhase);
        }
        if (reducedMotion || still) {
            applyFrame(staticThinkingFrame(resolved.role, activePhase), reducedMotion && activePhase === "typing");
            return undefined;
        }
        const rig = rigRef.current;
        applyFrame(sampleThinkingFrame(rig), false);
        if (!shouldAnimate || typeof requestAnimationFrame !== "function")
            return undefined;
        let rafId = 0;
        let lastTs = null;
        const tick = (ts) => {
            const dt = lastTs === null ? 0 : Math.max(0, (ts - lastTs) / 1000);
            lastTs = ts;
            if (dt > 0)
                advanceThinkingRig(rig, dt);
            applyFrame(sampleThinkingFrame(rig), false);
            rafId = requestAnimationFrame(tick);
        };
        rafId = requestAnimationFrame(tick);
        return () => {
            if (typeof cancelAnimationFrame === "function")
                cancelAnimationFrame(rafId);
        };
    }, [activePhase, index, initialMove, reducedMotion, resolved.role, shouldAnimate, still, uid]);
    const ariaLabel = activePhase === "done" ? `${name}, done` : activePhase === "typing" ? `${name}, typing` : `${name}, thinking`;
    return (_jsxs("span", { ref: hostRef, "data-testid": testId, "data-role": resolved.role, "data-state": activePhase === "done" ? "happy" : activePhase, "data-phase": activePhase, "data-visual-phase": initialFrame.visualPhase, "data-move": initialMove ?? initialFrame.move, "data-reduced-motion": reducedMotion ? "true" : undefined, "data-paused": shouldAnimate ? undefined : "true", role: "img", "aria-label": ariaLabel, style: { width: orbSize, height: orbSize }, className: cn("relative inline-grid shrink-0 place-items-center overflow-visible", className), children: [showAura && (_jsxs(_Fragment, { children: [_jsx("span", { "aria-hidden": "true", style: {
                            background: `radial-gradient(circle, ${accent.aura} 0%, ${accent.auraSoft} 55%, transparent 76%)`,
                        }, className: "pointer-events-none absolute -inset-1 rounded-full" }), _jsx("span", { "aria-hidden": "true", style: { borderColor: accent.ring }, className: "pointer-events-none absolute inset-0 rounded-full border" })] })), _jsxs("svg", { width: size, height: size, viewBox: BOT_VIEW_BOX, "aria-hidden": "true", focusable: "false", className: "relative block shrink-0 overflow-visible", children: [_jsxs("defs", { children: [_jsx("clipPath", { id: `${uid}-floor`, children: _jsx("rect", { x: BOT_FLOOR_CLIP_RECT.x, y: BOT_FLOOR_CLIP_RECT.y, width: BOT_FLOOR_CLIP_RECT.width, height: BOT_FLOOR_CLIP_RECT.height }) }), _jsxs("radialGradient", { id: `${uid}-body`, cx: BOT_BODY_GRADIENT_GEOMETRY.cx, cy: BOT_BODY_GRADIENT_GEOMETRY.cy, r: BOT_BODY_GRADIENT_GEOMETRY.r, children: [_jsx("stop", { offset: "0", stopColor: bodyTop }), _jsx("stop", { offset: "0.5", stopColor: bodyMid }), _jsx("stop", { offset: "1", stopColor: bodyBot })] }), _jsxs("linearGradient", { id: `${uid}-hair`, x1: "0", y1: "0", x2: "0", y2: "1", children: [_jsx("stop", { offset: "0", stopColor: hairTop }), _jsx("stop", { offset: "1", stopColor: hairBot })] })] }), _jsxs("g", { ref: allRef, children: [_jsx("circle", { ref: dot2Ref, "data-part": "typing-dot", cx: initialFrame.dot2.cx, cy: initialFrame.dot2.cy, r: initialFrame.dot2.visible ? (staticDots ? BOT_DOT_RADIUS : initialFrame.dot2.r) : 0, fill: `url(#${uid}-body)`, style: staticDots ? { opacity: 0.78 } : undefined }), _jsx("circle", { ref: dot3Ref, "data-part": "typing-dot", cx: initialFrame.dot3.cx, cy: initialFrame.dot3.cy, r: initialFrame.dot3.visible ? (staticDots ? BOT_DOT_RADIUS : initialFrame.dot3.r) : 0, fill: `url(#${uid}-body)` }), _jsxs("g", { ref: rigNodeRef, transform: formatRigTransform(initialFrame), style: staticDots ? { opacity: 0.55 } : undefined, children: [_jsx("g", { ref: hairRef, transform: formatHairTransform(initialFrame), fill: `url(#${uid}-hair)`, style: { opacity: initialFrame.hairOpacity }, children: isBuns ? (_jsxs(_Fragment, { children: [_jsx("g", { ref: bun1Ref, children: _jsx("path", { "data-part": "hair", d: SPACE_BUN_LEFT_PATH }) }), _jsx("g", { ref: bun2Ref, children: _jsx("path", { "data-part": "hair-bun-right", d: SPACE_BUN_RIGHT_PATH }) })] })) : (_jsx("path", { "data-part": "hair", d: resolved.hairstyle.path })) }), _jsx("circle", { "data-part": "disc", r: BOT_BODY_RADIUS, fill: `url(#${uid}-body)` }), _jsxs("g", { ref: leftEyeRef, "data-part": "eye-left", transform: formatEyeTransform(initialFrame.leftEye), style: { opacity: initialFrame.leftEye.opacity }, children: [_jsx("ellipse", { rx: 5.2, ry: 6.6, fill: BOT_FACE_INK }), _jsx("circle", { cx: -1.7, cy: -2.6, r: 1.86, fill: BOT_FACE_SPARK })] }), _jsxs("g", { ref: rightEyeRef, "data-part": "eye-right", transform: formatEyeTransform(initialFrame.rightEye), style: { opacity: initialFrame.rightEye.opacity }, children: [_jsx("ellipse", { rx: 5.2, ry: 6.6, fill: BOT_FACE_INK }), _jsx("circle", { cx: -1.7, cy: -2.6, r: 1.86, fill: BOT_FACE_SPARK })] }), _jsx("path", { ref: happyRef, "data-part": activePhase === "done" ? "eyes-happy" : undefined, d: BOT_HAPPY_EYES_PATH, fill: "none", stroke: BOT_FACE_INK, strokeWidth: 3.6, strokeLinecap: "round", transform: `translate(${initialFrame.happyTx.toFixed(2)} ${initialFrame.happyTy.toFixed(2)})`, style: { opacity: initialFrame.happyOpacity } })] })] })] })] }));
}
