import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
export function CloudVmIcon({ name, size = 14, style }) {
    const shared = {
        width: size,
        height: size,
        viewBox: "0 0 24 24",
        fill: "none",
        stroke: "currentColor",
        strokeWidth: 2,
        strokeLinecap: "round",
        strokeLinejoin: "round",
        "aria-hidden": true,
        style: { flexShrink: 0, ...style },
    };
    switch (name) {
        case "shield-check":
            return (_jsxs("svg", { ...shared, children: [_jsx("path", { d: "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" }), _jsx("path", { d: "m9 12 2 2 4-4" })] }));
        case "play":
            return (_jsx("svg", { ...shared, children: _jsx("polygon", { points: "6 4 20 12 6 20 6 4" }) }));
        case "moon":
            return (_jsx("svg", { ...shared, children: _jsx("path", { d: "M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" }) }));
        case "monitor":
            return (_jsxs("svg", { ...shared, children: [_jsx("rect", { x: "2", y: "3", width: "20", height: "14", rx: "2", ry: "2" }), _jsx("line", { x1: "8", y1: "21", x2: "16", y2: "21" }), _jsx("line", { x1: "12", y1: "17", x2: "12", y2: "21" })] }));
        case "hand":
            return (_jsxs("svg", { ...shared, children: [_jsx("path", { d: "M18 11V6a2 2 0 0 0-4 0" }), _jsx("path", { d: "M14 10V4a2 2 0 0 0-4 0v6" }), _jsx("path", { d: "M10 10.5V6a2 2 0 0 0-4 0v8" }), _jsx("path", { d: "M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2a8 8 0 0 1-7-4l-2.6-4.4a2 2 0 0 1 3.4-2.1L8 14" })] }));
        case "undo":
            return (_jsxs("svg", { ...shared, children: [_jsx("path", { d: "M3 7v6h6" }), _jsx("path", { d: "M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13" })] }));
        case "x":
            return (_jsxs("svg", { ...shared, children: [_jsx("line", { x1: "18", y1: "6", x2: "6", y2: "18" }), _jsx("line", { x1: "6", y1: "6", x2: "18", y2: "18" })] }));
    }
}
