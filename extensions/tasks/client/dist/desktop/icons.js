import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { TASKS_TOKENS, avatarPaletteFor } from "./theme.js";
function SvgBase({ size = 15, color, style, children }) {
    return (_jsx("svg", { "aria-hidden": "true", width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: color ?? "currentColor", strokeWidth: 1.85, strokeLinecap: "round", strokeLinejoin: "round", style: { flexShrink: 0, display: "inline-block", ...style }, children: children }));
}
/** Zero-dependency inline SVG icon helper for all Tasks Desktop surfaces. */
export function TasksDesktopIcon({ name, size = 15, color, style }) {
    switch (name) {
        case "check":
            return (_jsx(SvgBase, { size: size, color: color, style: style, children: _jsx("polyline", { points: "20 6 9 17 4 12" }) }));
        case "check-circle":
            return (_jsxs(SvgBase, { size: size, color: color, style: style, children: [_jsx("circle", { cx: "12", cy: "12", r: "9.5" }), _jsx("polyline", { points: "8.5 12.5 11 15 16 9.5" })] }));
        case "circle":
            return (_jsx(SvgBase, { size: size, color: color, style: style, children: _jsx("circle", { cx: "12", cy: "12", r: "9" }) }));
        case "circle-x":
            return (_jsxs(SvgBase, { size: size, color: color, style: style, children: [_jsx("circle", { cx: "12", cy: "12", r: "9.5" }), _jsx("line", { x1: "15", y1: "9", x2: "9", y2: "15" }), _jsx("line", { x1: "9", y1: "9", x2: "15", y2: "15" })] }));
        case "clock":
            return (_jsxs(SvgBase, { size: size, color: color, style: style, children: [_jsx("circle", { cx: "12", cy: "12", r: "9.5" }), _jsx("polyline", { points: "12 7 12 12 15.5 14" })] }));
        case "plus":
            return (_jsxs(SvgBase, { size: size, color: color, style: style, children: [_jsx("line", { x1: "12", y1: "5", x2: "12", y2: "19" }), _jsx("line", { x1: "5", y1: "12", x2: "19", y2: "12" })] }));
        case "x":
            return (_jsxs(SvgBase, { size: size, color: color, style: style, children: [_jsx("line", { x1: "18", y1: "6", x2: "6", y2: "18" }), _jsx("line", { x1: "6", y1: "6", x2: "18", y2: "18" })] }));
        case "search":
            return (_jsxs(SvgBase, { size: size, color: color, style: style, children: [_jsx("circle", { cx: "11", cy: "11", r: "7.5" }), _jsx("line", { x1: "20", y1: "20", x2: "16.4", y2: "16.4" })] }));
        case "chevron-right":
            return (_jsx(SvgBase, { size: size, color: color, style: style, children: _jsx("polyline", { points: "9 18 15 12 9 6" }) }));
        case "chevron-down":
            return (_jsx(SvgBase, { size: size, color: color, style: style, children: _jsx("polyline", { points: "6 9 12 15 18 9" }) }));
        case "arrow-right":
            return (_jsxs(SvgBase, { size: size, color: color, style: style, children: [_jsx("line", { x1: "5", y1: "12", x2: "19", y2: "12" }), _jsx("polyline", { points: "13 6 19 12 13 18" })] }));
        case "arrow-left":
            return (_jsxs(SvgBase, { size: size, color: color, style: style, children: [_jsx("line", { x1: "19", y1: "12", x2: "5", y2: "12" }), _jsx("polyline", { points: "11 18 5 12 11 6" })] }));
        case "git-branch":
            return (_jsxs(SvgBase, { size: size, color: color, style: style, children: [_jsx("line", { x1: "6", y1: "3", x2: "6", y2: "15" }), _jsx("circle", { cx: "18", cy: "6", r: "3" }), _jsx("circle", { cx: "6", cy: "18", r: "3" }), _jsx("path", { d: "M18 9a9 9 0 0 1-9 9" })] }));
        case "message":
            return (_jsx(SvgBase, { size: size, color: color, style: style, children: _jsx("path", { d: "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" }) }));
        case "list":
            return (_jsxs(SvgBase, { size: size, color: color, style: style, children: [_jsx("line", { x1: "8", y1: "6", x2: "21", y2: "6" }), _jsx("line", { x1: "8", y1: "12", x2: "21", y2: "12" }), _jsx("line", { x1: "8", y1: "18", x2: "21", y2: "18" }), _jsx("line", { x1: "3", y1: "6", x2: "3.01", y2: "6" }), _jsx("line", { x1: "3", y1: "12", x2: "3.01", y2: "12" }), _jsx("line", { x1: "3", y1: "18", x2: "3.01", y2: "18" })] }));
        case "list-checks":
            return (_jsxs(SvgBase, { size: size, color: color, style: style, children: [_jsx("path", { d: "M11 6h10" }), _jsx("path", { d: "M11 12h10" }), _jsx("path", { d: "M11 18h10" }), _jsx("path", { d: "M3 7l2 2 4-4" }), _jsx("path", { d: "M3 17l2 2 4-4" })] }));
        case "calendar":
            return (_jsxs(SvgBase, { size: size, color: color, style: style, children: [_jsx("rect", { x: "3", y: "4", width: "18", height: "18", rx: "2" }), _jsx("line", { x1: "16", y1: "2", x2: "16", y2: "6" }), _jsx("line", { x1: "8", y1: "2", x2: "8", y2: "6" }), _jsx("line", { x1: "3", y1: "10", x2: "21", y2: "10" })] }));
        case "sun":
            return (_jsxs(SvgBase, { size: size, color: color, style: style, children: [_jsx("circle", { cx: "12", cy: "12", r: "4" }), _jsx("line", { x1: "12", y1: "2", x2: "12", y2: "5" }), _jsx("line", { x1: "12", y1: "19", x2: "12", y2: "22" }), _jsx("line", { x1: "4.93", y1: "4.93", x2: "7.05", y2: "7.05" }), _jsx("line", { x1: "16.95", y1: "16.95", x2: "19.07", y2: "19.07" }), _jsx("line", { x1: "2", y1: "12", x2: "5", y2: "12" }), _jsx("line", { x1: "19", y1: "12", x2: "22", y2: "12" }), _jsx("line", { x1: "4.93", y1: "19.07", x2: "7.05", y2: "16.95" }), _jsx("line", { x1: "16.95", y1: "7.05", x2: "19.07", y2: "4.93" })] }));
        case "target":
            return (_jsxs(SvgBase, { size: size, color: color, style: style, children: [_jsx("circle", { cx: "12", cy: "12", r: "9.5" }), _jsx("circle", { cx: "12", cy: "12", r: "5.5" }), _jsx("circle", { cx: "12", cy: "12", r: "1.5", fill: "currentColor" })] }));
        case "folder":
            return (_jsx(SvgBase, { size: size, color: color, style: style, children: _jsx("path", { d: "M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" }) }));
        case "hash":
            return (_jsxs(SvgBase, { size: size, color: color, style: style, children: [_jsx("line", { x1: "4", y1: "9", x2: "20", y2: "9" }), _jsx("line", { x1: "4", y1: "15", x2: "20", y2: "15" }), _jsx("line", { x1: "10", y1: "3", x2: "8", y2: "21" }), _jsx("line", { x1: "16", y1: "3", x2: "14", y2: "21" })] }));
        case "users":
            return (_jsxs(SvgBase, { size: size, color: color, style: style, children: [_jsx("path", { d: "M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" }), _jsx("circle", { cx: "9", cy: "7", r: "4" }), _jsx("path", { d: "M23 21v-2a4 4 0 0 0-3-3.87" }), _jsx("path", { d: "M16 3.13a4 4 0 0 1 0 7.75" })] }));
        case "user":
            return (_jsxs(SvgBase, { size: size, color: color, style: style, children: [_jsx("path", { d: "M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" }), _jsx("circle", { cx: "12", cy: "7", r: "4" })] }));
        case "more-horizontal":
            return (_jsxs(SvgBase, { size: size, color: color, style: style, children: [_jsx("circle", { cx: "5", cy: "12", r: "1.5", fill: "currentColor", stroke: "none" }), _jsx("circle", { cx: "12", cy: "12", r: "1.5", fill: "currentColor", stroke: "none" }), _jsx("circle", { cx: "19", cy: "12", r: "1.5", fill: "currentColor", stroke: "none" })] }));
        case "link":
            return (_jsxs(SvgBase, { size: size, color: color, style: style, children: [_jsx("path", { d: "M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" }), _jsx("path", { d: "M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" })] }));
        case "file-text":
            return (_jsxs(SvgBase, { size: size, color: color, style: style, children: [_jsx("path", { d: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" }), _jsx("polyline", { points: "14 2 14 8 20 8" }), _jsx("line", { x1: "16", y1: "13", x2: "8", y2: "13" }), _jsx("line", { x1: "16", y1: "17", x2: "8", y2: "17" })] }));
        case "play":
            return (_jsx(SvgBase, { size: size, color: color, style: style, children: _jsx("polygon", { points: "6 4 20 12 6 20 6 4" }) }));
        case "pause":
            return (_jsxs(SvgBase, { size: size, color: color, style: style, children: [_jsx("rect", { x: "6", y: "4", width: "4", height: "16" }), _jsx("rect", { x: "14", y: "4", width: "4", height: "16" })] }));
        case "archive":
            return (_jsxs(SvgBase, { size: size, color: color, style: style, children: [_jsx("polyline", { points: "21 8 21 21 3 21 3 8" }), _jsx("rect", { x: "1", y: "3", width: "22", height: "5" }), _jsx("line", { x1: "10", y1: "12", x2: "14", y2: "12" })] }));
        case "refresh":
            return (_jsxs(SvgBase, { size: size, color: color, style: style, children: [_jsx("polyline", { points: "23 4 23 10 17 10" }), _jsx("path", { d: "M20.49 15a9 9 0 1 1-2.12-9.36L23 10" })] }));
        case "alert-triangle":
            return (_jsxs(SvgBase, { size: size, color: color, style: style, children: [_jsx("path", { d: "M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" }), _jsx("line", { x1: "12", y1: "9", x2: "12", y2: "13" }), _jsx("line", { x1: "12", y1: "17", x2: "12.01", y2: "17" })] }));
        case "shield":
            return (_jsx(SvgBase, { size: size, color: color, style: style, children: _jsx("path", { d: "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" }) }));
        case "sparkles":
            return (_jsx(SvgBase, { size: size, color: color, style: style, children: _jsx("path", { d: "M12 3l1.6 4.8L18.5 9.5l-4.9 1.7L12 16l-1.6-4.8L5.5 9.5l4.9-1.7L12 3z" }) }));
        case "terminal":
            return (_jsxs(SvgBase, { size: size, color: color, style: style, children: [_jsx("polyline", { points: "4 17 10 11 4 5" }), _jsx("line", { x1: "12", y1: "19", x2: "20", y2: "19" })] }));
        case "layout-grid":
            return (_jsxs(SvgBase, { size: size, color: color, style: style, children: [_jsx("rect", { x: "3", y: "3", width: "7", height: "7", rx: "1" }), _jsx("rect", { x: "14", y: "3", width: "7", height: "7", rx: "1" }), _jsx("rect", { x: "14", y: "14", width: "7", height: "7", rx: "1" }), _jsx("rect", { x: "3", y: "14", width: "7", height: "7", rx: "1" })] }));
        case "columns":
            return (_jsxs(SvgBase, { size: size, color: color, style: style, children: [_jsx("rect", { x: "3", y: "3", width: "18", height: "18", rx: "2" }), _jsx("line", { x1: "9", y1: "3", x2: "9", y2: "21" }), _jsx("line", { x1: "15", y1: "3", x2: "15", y2: "21" })] }));
        case "sliders":
            return (_jsxs(SvgBase, { size: size, color: color, style: style, children: [_jsx("line", { x1: "4", y1: "21", x2: "4", y2: "14" }), _jsx("line", { x1: "4", y1: "10", x2: "4", y2: "3" }), _jsx("line", { x1: "12", y1: "21", x2: "12", y2: "12" }), _jsx("line", { x1: "12", y1: "8", x2: "12", y2: "3" }), _jsx("line", { x1: "20", y1: "21", x2: "20", y2: "16" }), _jsx("line", { x1: "20", y1: "12", x2: "20", y2: "3" }), _jsx("line", { x1: "1", y1: "14", x2: "7", y2: "14" }), _jsx("line", { x1: "9", y1: "8", x2: "15", y2: "8" }), _jsx("line", { x1: "17", y1: "16", x2: "23", y2: "16" })] }));
        case "external-link":
            return (_jsxs(SvgBase, { size: size, color: color, style: style, children: [_jsx("path", { d: "M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" }), _jsx("polyline", { points: "15 3 21 3 21 9" }), _jsx("line", { x1: "10", y1: "14", x2: "21", y2: "3" })] }));
        case "undo":
            return (_jsxs(SvgBase, { size: size, color: color, style: style, children: [_jsx("polyline", { points: "9 14 4 9 9 4" }), _jsx("path", { d: "M20 20v-7a4 4 0 0 0-4-4H4" })] }));
        case "trash":
            return (_jsxs(SvgBase, { size: size, color: color, style: style, children: [_jsx("polyline", { points: "3 6 5 6 21 6" }), _jsx("path", { d: "M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" }), _jsx("path", { d: "M10 11v6" }), _jsx("path", { d: "M14 11v6" })] }));
        case "edit":
            return (_jsxs(SvgBase, { size: size, color: color, style: style, children: [_jsx("path", { d: "M12 20h9" }), _jsx("path", { d: "M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4L16.5 3.5z" })] }));
        case "flag":
            return (_jsxs(SvgBase, { size: size, color: color, style: style, children: [_jsx("path", { d: "M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" }), _jsx("line", { x1: "4", y1: "22", x2: "4", y2: "15" })] }));
        case "minus":
            return (_jsx(SvgBase, { size: size, color: color, style: style, children: _jsx("line", { x1: "5", y1: "12", x2: "19", y2: "12" }) }));
    }
}
/** Work-item finish-line status glyph (`ok`, `bad`, `go`, `hand`, `x`, `ask`, `q`, `need`, `hollow`). */
export function WorkItemGlyph({ state, size = 16, style, }) {
    return (_jsx("svg", { width: size, height: size, viewBox: "0 0 16 16", fill: "none", "data-glyph": state, "aria-hidden": "true", style: { flexShrink: 0, display: "inline-block", ...style }, children: state === "ok" ? (_jsxs(_Fragment, { children: [_jsx("circle", { cx: "8", cy: "8", r: "7.5", fill: TASKS_TOKENS.success }), _jsx("path", { d: "M4.8 8.3l2.2 2.2 4.3-4.7", stroke: TASKS_TOKENS.bg, strokeWidth: "1.8", strokeLinecap: "round", strokeLinejoin: "round" })] })) : state === "bad" ? (_jsxs(_Fragment, { children: [_jsx("circle", { cx: "8", cy: "8", r: "7.5", fill: TASKS_TOKENS.danger }), _jsx("path", { d: "M5.4 5.4l5.2 5.2M10.6 5.4l-5.2 5.2", stroke: TASKS_TOKENS.bg, strokeWidth: "1.8", strokeLinecap: "round" })] })) : state === "go" ? (_jsxs(_Fragment, { children: [_jsx("circle", { cx: "8", cy: "8", r: "6.7", stroke: TASKS_TOKENS.success, strokeWidth: "1.6", opacity: "0.45" }), _jsx("circle", { cx: "8", cy: "8", r: "3.4", fill: TASKS_TOKENS.success })] })) : state === "hand" ? (_jsxs(_Fragment, { children: [_jsx("circle", { cx: "8", cy: "8", r: "7.5", fill: TASKS_TOKENS.textFaint }), _jsx("path", { d: "M4.8 8.3l2.2 2.2 4.3-4.7", stroke: TASKS_TOKENS.bg, strokeWidth: "1.8", strokeLinecap: "round", strokeLinejoin: "round" })] })) : state === "x" ? (_jsxs(_Fragment, { children: [_jsx("circle", { cx: "8", cy: "8", r: "6.7", stroke: TASKS_TOKENS.textFaint, strokeWidth: "1.6" }), _jsx("path", { d: "M3.5 12.5l9-9", stroke: TASKS_TOKENS.textFaint, strokeWidth: "1.6" })] })) : state === "ask" ? (_jsxs(_Fragment, { children: [_jsx("circle", { cx: "8", cy: "8", r: "6.7", stroke: TASKS_TOKENS.text, strokeWidth: "1.6" }), _jsx("circle", { cx: "8", cy: "8", r: "1.8", fill: TASKS_TOKENS.text })] })) : state === "q" ? (_jsxs(_Fragment, { children: [_jsx("circle", { cx: "8", cy: "8", r: "6.7", stroke: TASKS_TOKENS.textFaint, strokeWidth: "1.6" }), _jsx("path", { d: "M6.2 6.4a1.8 1.8 0 1 1 2.7 1.6c-.6.35-.9.6-.9 1.2M8 11.3v.01", stroke: TASKS_TOKENS.textFaint, strokeWidth: "1.5", strokeLinecap: "round" })] })) : state === "need" ? (_jsx("circle", { cx: "8", cy: "8", r: "5", fill: TASKS_TOKENS.ringNeeds })) : (_jsx("circle", { cx: "8", cy: "8", r: "6.7", stroke: TASKS_TOKENS.borderHeavy, strokeWidth: "1.6", strokeDasharray: "2.6 2.6" })) }));
}
/** 16x16 issue ring status glyph (`needs`, `moving`, `paused`, `waiting`, `done`). */
export function IssueStatusGlyph({ state, size = 16, }) {
    if (state === "done") {
        return (_jsxs("svg", { width: size, height: size, viewBox: "0 0 16 16", fill: "none", "aria-hidden": "true", style: { flexShrink: 0, color: TASKS_TOKENS.textFaint }, children: [_jsx("circle", { cx: "8", cy: "8", r: "6.5", stroke: "currentColor", strokeWidth: "1.5" }), _jsx("path", { d: "M5.2 8.2l2 2 3.8-4", stroke: "currentColor", strokeWidth: "1.5", strokeLinecap: "round", strokeLinejoin: "round" })] }));
    }
    const color = state === "needs" ? TASKS_TOKENS.ringNeeds : state === "moving" ? TASKS_TOKENS.success : TASKS_TOKENS.textFaint;
    return (_jsx("svg", { width: size, height: size, viewBox: "0 0 16 16", fill: "none", stroke: color, "data-state": state, "aria-hidden": "true", style: { flexShrink: 0 }, children: state === "needs" ? (_jsxs(_Fragment, { children: [_jsx("circle", { cx: "8", cy: "8", r: "6.6", fill: color, stroke: "none" }), _jsx("path", { d: "M8 4.7v3.9M8 11.2v.1", stroke: TASKS_TOKENS.bg, strokeWidth: "1.8", strokeLinecap: "round" })] })) : state === "moving" ? (_jsxs(_Fragment, { children: [_jsx("circle", { cx: "8", cy: "8", r: "5.8", strokeWidth: "1.6" }), _jsx("path", { d: "M8 4.6a3.4 3.4 0 0 1 0 6.8z", fill: color, stroke: "none" })] })) : state === "paused" ? (_jsxs(_Fragment, { children: [_jsx("circle", { cx: "8", cy: "8", r: "6", strokeWidth: "1.4", strokeDasharray: "2.2 2.5" }), _jsx("path", { d: "M6.6 5.7v4.6M9.4 5.7v4.6", strokeWidth: "1.5", strokeLinecap: "round" })] })) : (_jsx("circle", { cx: "8", cy: "8", r: "6", strokeWidth: "1.4", strokeDasharray: "2.2 2.5" })) }));
}
/** Concentric emblem representing `# issues`. */
export function IssueEmblem({ size = 20 }) {
    return (_jsxs("svg", { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: TASKS_TOKENS.info, strokeLinecap: "round", "aria-hidden": "true", style: { flexShrink: 0 }, children: [_jsx("circle", { cx: "12", cy: "12", r: "9", strokeWidth: "2", strokeDasharray: "14.6 4.25" }), _jsx("circle", { cx: "12", cy: "12", r: "3.4", fill: "currentColor", stroke: "none" })] }));
}
/** Three status marks for thread update rows: finished (check), stuck (!), stopped (slash). */
export function ThreadStatusGlyph({ kind }) {
    return (_jsx("svg", { width: 16, height: 16, viewBox: "0 0 16 16", fill: "none", "aria-hidden": "true", style: { display: "block", flexShrink: 0 }, children: kind === "done" ? (_jsxs(_Fragment, { children: [_jsx("circle", { cx: 8, cy: 8, r: 7.5, fill: TASKS_TOKENS.success }), _jsx("path", { d: "M4.8 8.3L7 10.5L11.3 5.8", stroke: TASKS_TOKENS.bg, strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" })] })) : kind === "stuck" ? (_jsxs(_Fragment, { children: [_jsx("circle", { cx: 8, cy: 8, r: 7.5, fill: TASKS_TOKENS.danger }), _jsx("path", { d: "M8 4.3V8.7", stroke: TASKS_TOKENS.bg, strokeWidth: 1.9, strokeLinecap: "round" }), _jsx("circle", { cx: 8, cy: 11.5, r: 1, fill: TASKS_TOKENS.bg })] })) : (_jsxs(_Fragment, { children: [_jsx("circle", { cx: 8, cy: 8, r: 6.7, stroke: TASKS_TOKENS.textFaint, strokeWidth: 1.6 }), _jsx("path", { d: "M3.5 12.5L12.5 3.5", stroke: TASKS_TOKENS.textFaint, strokeWidth: 1.6 })] })) }));
}
/** Self-contained circular or rounded-square avatar tile for teammates and leads. */
export function AvatarBadge({ name, seed, size = 24, radius, }) {
    const palette = avatarPaletteFor(seed || name);
    const initial = (name.trim().charAt(0) || "?").toUpperCase();
    return (_jsx("span", { "aria-hidden": "true", style: {
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            width: size,
            height: size,
            borderRadius: radius ?? Math.round(size / 2),
            backgroundColor: palette.bg,
            color: palette.fg,
            fontSize: Math.max(10, Math.round(size * 0.44)),
            fontWeight: 700,
            flexShrink: 0,
            userSelect: "none",
        }, children: initial }));
}
