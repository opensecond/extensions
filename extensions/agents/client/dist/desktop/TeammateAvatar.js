import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useId } from "react";
import { BOT_BODY_GRADIENT_GEOMETRY, BOT_BODY_RADIUS, BOT_VIEW_BOX, resolveCoreBotIcon, } from "../icons/index.js";
import { TEAMMATE_CAST, TEAMMATE_FACE_INK, TEAMMATE_FACE_SPARK, castTileBackground } from "./cast.js";
import { cn } from "./types.js";
export const TEAMMATE_STATES = ["idle", "working", "waiting", "happy", "resting"];
/** The words that say what the face shows: a face is decoration, so its state is always in its name too. */
export const TEAMMATE_STATE_WORDS = {
    idle: "here",
    working: "working",
    waiting: "waiting for you",
    happy: "done",
    resting: "resting",
};
/** The drawing's frame: the head sits in a 128 by 110 box with room above it for dots, a question or sleep. */
export const TEAMMATE_VIEW_BOX = "-64 -72 128 110";
function Eye({ x }) {
    return (_jsxs("g", { className: "eh-tm-lid", children: [_jsx("ellipse", { cx: x, cy: -2, rx: 5.2, ry: 6.6, fill: TEAMMATE_FACE_INK }), _jsx("ellipse", { cx: x - 1.7, cy: -4.6, rx: 1.86, ry: 1.86, fill: TEAMMATE_FACE_SPARK })] }));
}
function sanitizeId(raw) {
    return raw.replace(/[^a-zA-Z0-9_-]/g, "") || "tm";
}
function BotIconLayers({ uid, hairPath, gradients, hands, state, }) {
    const [bodyTop, bodyMid, bodyBot] = gradients.body;
    const [hairTop, hairBot] = gradients.hair;
    const [handTop, handBot] = gradients.hands;
    const eyesOpen = state === "idle" || state === "working" || state === "waiting";
    const stroke = { fill: "none", stroke: TEAMMATE_FACE_INK, strokeWidth: 4.2, strokeLinecap: "round", strokeLinejoin: "round" };
    return (_jsxs(_Fragment, { children: [_jsxs("defs", { children: [_jsxs("radialGradient", { id: `${uid}-body`, cx: BOT_BODY_GRADIENT_GEOMETRY.cx, cy: BOT_BODY_GRADIENT_GEOMETRY.cy, r: BOT_BODY_GRADIENT_GEOMETRY.r, children: [_jsx("stop", { offset: "0", stopColor: bodyTop }), _jsx("stop", { offset: "0.5", stopColor: bodyMid }), _jsx("stop", { offset: "1", stopColor: bodyBot })] }), _jsxs("linearGradient", { id: `${uid}-hair`, x1: "0", y1: "0", x2: "0", y2: "1", children: [_jsx("stop", { offset: "0", stopColor: hairTop }), _jsx("stop", { offset: "1", stopColor: hairBot })] }), hands && (_jsxs("linearGradient", { id: `${uid}-hand`, x1: "0", y1: "0", x2: "0", y2: "1", children: [_jsx("stop", { offset: "0", stopColor: handTop }), _jsx("stop", { offset: "1", stopColor: handBot })] }))] }), _jsx("path", { "data-part": "hair", d: hairPath, fill: `url(#${uid}-hair)` }), _jsx("circle", { "data-part": "disc", r: BOT_BODY_RADIUS, fill: `url(#${uid}-body)` }), eyesOpen && (_jsxs("g", { className: "eh-tm-gaze", "data-part": "eyes-open", children: [_jsx(Eye, { x: -11.5 }), _jsx(Eye, { x: 11.5 })] })), state === "happy" && _jsx("path", { "data-part": "eyes-happy", d: "M-17.5 1L-11.5 -6L-5.5 1M5.5 1L11.5 -6L17.5 1", ...stroke }), state === "resting" && _jsx("path", { "data-part": "eyes-shut", d: "M-17 -2Q-11.5 4 -6 -2M6 -2Q11.5 4 17 -2", ...stroke }), hands && (_jsxs("g", { "data-part": "hands", children: [_jsx("ellipse", { cx: -19, cy: 30, rx: 7.1, ry: 6.8, fill: TEAMMATE_FACE_INK, opacity: 0.09 }), _jsx("ellipse", { cx: -19, cy: 28, rx: 6.8, ry: 6.8, fill: `url(#${uid}-hand)` }), _jsx("ellipse", { cx: 19, cy: 30, rx: 7.1, ry: 6.8, fill: TEAMMATE_FACE_INK, opacity: 0.09 }), _jsx("ellipse", { cx: 19, cy: 28, rx: 6.8, ry: 6.8, fill: `url(#${uid}-hand)` })] }))] }));
}
/** Compact square bot mark for small circular emblems (18px–28px) using the native `-52 -61 104 104` frame. */
export function BotIconMark({ role = "lead", hairstyle, preset, hands = false, size = 20, className, }) {
    const uid = sanitizeId(useId());
    const resolved = resolveCoreBotIcon({ role, hairstyle, preset });
    return (_jsx("svg", { width: size, height: size, viewBox: BOT_VIEW_BOX, className: cn("block shrink-0", className), "aria-hidden": "true", focusable: "false", children: _jsx(BotIconLayers, { uid: uid, hairPath: resolved.hairstyle.path, gradients: resolved.member.gradients, hands: hands, state: "idle" }) }));
}
/**
 * A teammate from the official OpenSecond cast: a shaded circular character with its hairstyle from the 25-style
 * library and a face that shows its live state. Plain SVG with no dependencies; it breathes, blinks and looks about,
 * and every movement stops under reduced motion.
 */
export function TeammateAvatar({ role, hairstyle, preset, hands = false, state = "idle", size = 32, name, reducedMotion = false, decorative = false, className, "data-testid": testId, }) {
    const uid = sanitizeId(useId());
    const resolved = resolveCoreBotIcon({ role: role ?? (preset ? undefined : "lead"), hairstyle, preset });
    const who = TEAMMATE_CAST[resolved.role];
    const label = `${name?.trim() || who.label}, ${TEAMMATE_STATE_WORDS[state]}`;
    return (_jsx("span", { role: decorative ? undefined : "img", "aria-label": decorative ? undefined : label, "aria-hidden": decorative ? true : undefined, "data-testid": testId, "data-role": resolved.role, "data-hairstyle": resolved.style, "data-state": state, "data-still": reducedMotion ? "true" : undefined, title: decorative ? undefined : label, style: { width: `${size}px`, aspectRatio: "128 / 110" }, className: cn("eh-teammate relative inline-block shrink-0 select-none leading-none", className), children: _jsxs("svg", { viewBox: TEAMMATE_VIEW_BOX, className: "block h-full w-full overflow-visible", "aria-hidden": "true", focusable: "false", children: [_jsx("g", { className: "eh-tm-body", children: _jsx(BotIconLayers, { uid: uid, hairPath: resolved.hairstyle.path, gradients: resolved.member.gradients, hands: hands, state: state }) }), state === "working" && (_jsxs("g", { "data-part": "thinking", fill: who.deep, className: "eh-tm-dots", children: [_jsx("circle", { cx: 33, cy: -39, r: 3 }), _jsx("circle", { cx: 42, cy: -48, r: 4.4 }), _jsx("circle", { cx: 54, cy: -58, r: 6 })] })), state === "waiting" && (_jsxs("g", { "data-part": "waiting", children: [_jsx("circle", { cx: 46, cy: -48, r: 15, style: { fill: `var(--eh-sun, ${TEAMMATE_CAST.lead.disc})` } }), _jsx("text", { x: 46, y: -37, textAnchor: "middle", fontSize: 30, fontWeight: 800, fill: TEAMMATE_FACE_INK, fontFamily: "var(--eh-font-sans)", children: "?" })] })), state === "resting" && (_jsxs("g", { "data-part": "sleep", fill: who.deep, fontWeight: 800, fontFamily: "var(--eh-font-sans)", children: [_jsx("text", { x: 33, y: -36, fontSize: 19, children: "z" }), _jsx("text", { x: 46, y: -50, fontSize: 26, children: "z" })] }))] }) }));
}
const SINGLE_HEIGHT_SHARE = 0.82;
const CHARACTER_HEIGHT_UNITS = 86;
const DRAWING_WIDTH = 128;
const OPTICAL_CENTER_Y = -8.5;
const VIEW_BOX_MIN_Y = -72;
function facePlacement(tile, heightShare, cx = 0.5, cy = 0.5) {
    const scale = (tile * heightShare) / CHARACTER_HEIGHT_UNITS;
    const width = DRAWING_WIDTH * scale;
    return {
        width,
        style: {
            position: "absolute",
            left: `${tile * cx - (DRAWING_WIDTH / 2) * scale}px`,
            top: `${tile * cy - (OPTICAL_CENTER_Y - VIEW_BOX_MIN_Y) * scale}px`,
        },
    };
}
/** One teammate in a rounded tile tinted with its colour. */
export function CastTile({ role, hairstyle, hands, state = "idle", size = 40, radius, name, decorative = true, className, "data-testid": testId, }) {
    const placement = facePlacement(size, SINGLE_HEIGHT_SHARE);
    return (_jsx("span", { "data-testid": testId, "data-role": role, style: { width: size, height: size, borderRadius: radius ?? Math.round(size * 0.3), background: castTileBackground(role) }, className: cn("relative inline-block shrink-0 overflow-hidden", className), children: _jsx("span", { style: placement.style, children: _jsx(TeammateAvatar, { role: role, hairstyle: hairstyle, hands: hands, state: state, size: placement.width, name: name, decorative: decorative, "data-testid": testId ? `${testId}-face` : undefined }) }) }));
}
const GROUP_LAYOUT = {
    2: [
        { cx: 0.33, cy: 0.37, share: 0.52 },
        { cx: 0.67, cy: 0.65, share: 0.52 },
    ],
    3: [
        { cx: 0.5, cy: 0.32, share: 0.48 },
        { cx: 0.27, cy: 0.68, share: 0.45 },
        { cx: 0.73, cy: 0.68, share: 0.45 },
    ],
};
/** A channel's tile: two or three of its teammates' faces together on the quiet tile ground. */
export function CastGroupTile({ roles, size = 40, radius, className, }) {
    const shown = roles.slice(0, 3);
    if (shown.length === 1)
        return _jsx(CastTile, { role: shown[0], size: size, radius: radius, className: className });
    const layout = GROUP_LAYOUT[shown.length === 2 ? 2 : 3];
    return (_jsx("span", { "aria-hidden": "true", style: {
            width: size,
            height: size,
            borderRadius: radius ?? Math.round(size * 0.3),
            background: "var(--eh-cast-tile)",
        }, className: cn("relative inline-block shrink-0 overflow-hidden", className), children: shown.map((role, idx) => {
            const slot = layout[idx];
            if (!slot)
                return null;
            const placement = facePlacement(size, slot.share, slot.cx, slot.cy);
            return (_jsx("span", { style: placement.style, children: _jsx(TeammateAvatar, { role: role, size: placement.width, decorative: true }) }, `${role}-${idx}`));
        }) }));
}
