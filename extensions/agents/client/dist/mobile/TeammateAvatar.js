import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useId } from "react";
import { BOT_BODY_GRADIENT_GEOMETRY, BOT_BODY_RADIUS, BOT_CAST, BOT_FACE_INK, BOT_FACE_SPARK, BOT_HAIRSTYLES, BOT_VIEW_BOX, botGradients, resolveBotIcon, resolveBotRole, } from "../icons/index.js";
import { resolveAgentsMobileTheme, useOptionalAgentsMobileHost } from "./types.js";
/** Each cast role's signature hairstyle from the shared library. */
export const CAST_STYLES = {
    lead: BOT_HAIRSTYLES[BOT_CAST.lead.defaultStyle],
    coder: BOT_HAIRSTYLES[BOT_CAST.coder.defaultStyle],
    scout: BOT_HAIRSTYLES[BOT_CAST.scout.defaultStyle],
    everyday: BOT_HAIRSTYLES[BOT_CAST.everyday.defaultStyle],
    guard: BOT_HAIRSTYLES[BOT_CAST.guard.defaultStyle],
};
/** Side of the square a face is drawn in, in the disc's coordinate units. */
export const FACE_SIDE = 108;
/** Visual midpoint of each cast member's whole silhouette, hairstyle and all, from its disc's center. */
export const CAST_MIDDLE = {
    lead: CAST_STYLES.lead.center,
    coder: CAST_STYLES.coder.center,
    scout: CAST_STYLES.scout.center,
    everyday: CAST_STYLES.everyday.center,
    guard: CAST_STYLES.guard.center,
};
/** Computes top/left offsets so a face's disc center lands on `(x, y)`. */
export function facePlacement(role, size, x, y) {
    const unit = size / FACE_SIDE;
    const middle = CAST_MIDDLE[role];
    return { left: x + middle.x * unit - size / 2, top: y + middle.y * unit - size / 2 };
}
/** Resolves which cast character a teammate is drawn as. */
export function castRoleFor(teammate) {
    return resolveBotRole(teammate);
}
/** Accessible screen-reader label combining teammate name and current state. */
export function castLabel(name, state) {
    switch (state) {
        case "working":
            return `${name}, working`;
        case "waiting":
            return `${name}, waiting on you`;
        case "happy":
            return `${name}, done`;
        case "sleep":
            return `${name}, asleep`;
        default:
            return name;
    }
}
function sanitizeId(raw) {
    return raw.replace(/[^a-zA-Z0-9_-]/g, "") || "tm";
}
/**
 * Draws a teammate's official character whole and centered around the origin using injected SVG primitives:
 * shaded circular disc, official hairstyle path behind it, two eyes (shut while asleep), and optional round hands.
 */
export function CastFace({ role, ink, hairstyle, hands = false, centered = true, ui: uiOverride }) {
    const host = useOptionalAgentsMobileHost();
    const ui = uiOverride ?? host?.ui;
    if (!ui) {
        throw new Error("CastFace requires an AgentsMobileHostProvider or explicit `ui` prop.");
    }
    const { Circle, Defs, Ellipse, G, LinearGradient, Path, RadialGradient, Stop } = ui;
    const uid = sanitizeId(useId());
    const resolved = resolveBotIcon({ role, hairstyle });
    const gradients = botGradients(ink.fill, ink.deep);
    const [bodyTop, bodyMid, bodyBot] = gradients.body;
    const [hairTop, hairBot] = gradients.hair;
    const [handTop, handBot] = gradients.hands;
    const middle = resolved.hairstyle.center;
    const transform = centered ? `translate(${-middle.x} ${-middle.y})` : undefined;
    return (_jsxs(G, { transform: transform, children: [_jsxs(Defs, { children: [RadialGradient ? (_jsxs(RadialGradient, { id: `${uid}-body`, cx: BOT_BODY_GRADIENT_GEOMETRY.cx, cy: BOT_BODY_GRADIENT_GEOMETRY.cy, rx: BOT_BODY_GRADIENT_GEOMETRY.r, ry: BOT_BODY_GRADIENT_GEOMETRY.r, fx: BOT_BODY_GRADIENT_GEOMETRY.cx, fy: BOT_BODY_GRADIENT_GEOMETRY.cy, children: [_jsx(Stop, { offset: "0", stopColor: bodyTop }), _jsx(Stop, { offset: "0.5", stopColor: bodyMid }), _jsx(Stop, { offset: "1", stopColor: bodyBot })] })) : (_jsxs(LinearGradient, { id: `${uid}-body`, x1: "0", y1: "0", x2: "0", y2: "1", children: [_jsx(Stop, { offset: "0", stopColor: bodyTop }), _jsx(Stop, { offset: "0.5", stopColor: bodyMid }), _jsx(Stop, { offset: "1", stopColor: bodyBot })] })), _jsxs(LinearGradient, { id: `${uid}-hair`, x1: "0", y1: "0", x2: "0", y2: "1", children: [_jsx(Stop, { offset: "0", stopColor: hairTop }), _jsx(Stop, { offset: "1", stopColor: hairBot })] }), hands ? (_jsxs(LinearGradient, { id: `${uid}-hand`, x1: "0", y1: "0", x2: "0", y2: "1", children: [_jsx(Stop, { offset: "0", stopColor: handTop }), _jsx(Stop, { offset: "1", stopColor: handBot })] })) : null] }), _jsx(Path, { d: resolved.hairstyle.path, fill: `url(#${uid}-hair)` }), _jsx(Circle, { r: BOT_BODY_RADIUS, fill: `url(#${uid}-body)` }), ink.asleep ? (_jsx(Path, { d: "M-17 -2Q-11.5 4 -6 -2M6 -2Q11.5 4 17 -2", stroke: ink.eye, strokeWidth: 3.2, strokeLinecap: "round", fill: "none" })) : ink.happy ? (_jsx(Path, { d: "M-17.5 1L-11.5 -6L-5.5 1M5.5 1L11.5 -6L17.5 1", stroke: ink.eye, strokeWidth: 4.2, strokeLinecap: "round", strokeLinejoin: "round", fill: "none" })) : Ellipse ? (_jsxs(G, { children: [_jsx(Ellipse, { cx: -11.5, cy: -2, rx: 5.2, ry: 6.6, fill: ink.eye }), _jsx(Ellipse, { cx: -13.2, cy: -4.6, rx: 1.86, ry: 1.86, fill: BOT_FACE_SPARK }), _jsx(Ellipse, { cx: 11.5, cy: -2, rx: 5.2, ry: 6.6, fill: ink.eye }), _jsx(Ellipse, { cx: 9.8, cy: -4.6, rx: 1.86, ry: 1.86, fill: BOT_FACE_SPARK })] })) : (_jsxs(G, { children: [_jsx(Circle, { cx: -11.5, cy: -2, r: 5.6, fill: ink.eye }), _jsx(Circle, { cx: -13.2, cy: -4.6, r: 1.86, fill: BOT_FACE_SPARK }), _jsx(Circle, { cx: 11.5, cy: -2, r: 5.6, fill: ink.eye }), _jsx(Circle, { cx: 9.8, cy: -4.6, r: 1.86, fill: BOT_FACE_SPARK })] })), hands ? (Ellipse ? (_jsxs(G, { children: [_jsx(Ellipse, { cx: -19, cy: 30, rx: 7.1, ry: 6.8, fill: BOT_FACE_INK, opacity: 0.09 }), _jsx(Ellipse, { cx: -19, cy: 28, rx: 6.8, ry: 6.8, fill: `url(#${uid}-hand)` }), _jsx(Ellipse, { cx: 19, cy: 30, rx: 7.1, ry: 6.8, fill: BOT_FACE_INK, opacity: 0.09 }), _jsx(Ellipse, { cx: 19, cy: 28, rx: 6.8, ry: 6.8, fill: `url(#${uid}-hand)` })] })) : (_jsxs(G, { children: [_jsx(Circle, { cx: -19, cy: 30, r: 7, fill: BOT_FACE_INK, opacity: 0.09 }), _jsx(Circle, { cx: -19, cy: 28, r: 6.8, fill: `url(#${uid}-hand)` }), _jsx(Circle, { cx: 19, cy: 30, r: 7, fill: BOT_FACE_INK, opacity: 0.09 }), _jsx(Circle, { cx: 19, cy: 28, r: 6.8, fill: `url(#${uid}-hand)` })] }))) : null] }));
}
/**
 * A teammate's face (`CastFace`), with status indicators around it: a sun dot while waiting,
 * a blue dot while working, and an ink star for the lead assistant.
 */
export function TeammateAvatar({ role, hairstyle, preset, hands = false, name, state = "idle", size = 40, lead = false, frame = "centered", testID, ui: uiOverride, }) {
    const ctxHost = useOptionalAgentsMobileHost();
    const ui = uiOverride ?? ctxHost?.ui;
    if (!ui) {
        throw new Error("TeammateAvatar requires an AgentsMobileHostProvider or explicit `ui` prop.");
    }
    const theme = resolveAgentsMobileTheme(ui.theme);
    const { Circle, G, Path, Svg, View } = ui;
    const { warm, colors } = theme;
    const resolved = resolveBotIcon({ role, hairstyle, preset });
    const member = BOT_CAST[resolved.role];
    const ink = {
        fill: warm.cast[resolved.role] ?? member.disc,
        deep: member.deep,
        eye: BOT_FACE_INK,
        asleep: state === "sleep",
        happy: state === "happy",
    };
    const nativeFrame = frame === "native";
    const viewBox = nativeFrame ? BOT_VIEW_BOX : `${-FACE_SIDE / 2} ${-FACE_SIDE / 2} ${FACE_SIDE} ${FACE_SIDE}`;
    return (_jsx(View, { testID: testID, accessible: true, accessibilityRole: "image", accessibilityLabel: castLabel(name, state), style: { width: size, height: size, opacity: ink.asleep ? 0.6 : 1 }, children: _jsxs(Svg, { width: size, height: size, viewBox: viewBox, children: [_jsx(CastFace, { role: resolved.role, ink: ink, hairstyle: resolved.style, hands: hands, centered: !nativeFrame, ui: ui }), state === "waiting" ? (_jsx(Circle, { testID: "teammate-waiting-dot", cx: 34, cy: -34, r: 11, fill: warm.sun, stroke: colors.background, strokeWidth: 4 })) : null, state === "working" ? _jsx(Circle, { cx: 34, cy: -34, r: 8, fill: warm.work, stroke: colors.background, strokeWidth: 4 }) : null, lead ? (_jsxs(G, { testID: "teammate-lead-star", transform: "translate(35 35)", children: [_jsx(Circle, { r: 17, fill: colors.text, stroke: warm.paper, strokeWidth: 4 }), _jsx(Path, { d: "M0 -9L2.6 -2.8L9.2 -2.6L4 1.5L5.8 8L0 4.3L-5.8 8L-4 1.5L-9.2 -2.6L-2.6 -2.8Z", fill: warm.sun })] })) : null] }) }));
}
