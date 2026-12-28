import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
export function OpsIcon({ name, size = 14, style }) {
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
        case "bug":
            return (_jsxs("svg", { ...shared, children: [_jsx("path", { d: "m8 2 1.88 1.88" }), _jsx("path", { d: "M14.12 3.88 16 2" }), _jsx("path", { d: "M9 7.13v-1a3.003 3.003 0 1 1 6 0v1" }), _jsx("path", { d: "M12 20c-3.3 0-6-2.7-6-6v-3a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v3c0 3.3-2.7 6-6 6" }), _jsx("path", { d: "M12 20v-9" }), _jsx("path", { d: "M6.53 9C4.6 8.8 3 7.1 3 5" }), _jsx("path", { d: "M6 13H2" }), _jsx("path", { d: "M3 21c0-2.1 1.7-3.9 3.8-4" }), _jsx("path", { d: "M20.97 5c0 2.1-1.6 3.8-3.5 4" }), _jsx("path", { d: "M22 13h-4" }), _jsx("path", { d: "M17.2 17c2.1.1 3.8 1.9 3.8 4" })] }));
        case "check":
            return (_jsx("svg", { ...shared, children: _jsx("path", { d: "M20 6 9 17l-5-5" }) }));
        case "chevron-right":
            return (_jsx("svg", { ...shared, children: _jsx("path", { d: "m9 18 6-6-6-6" }) }));
        case "clock":
            return (_jsxs("svg", { ...shared, children: [_jsx("circle", { cx: "12", cy: "12", r: "10" }), _jsx("polyline", { points: "12 6 12 12 16 14" })] }));
        case "cloud-off":
            return (_jsxs("svg", { ...shared, children: [_jsx("path", { d: "m2 2 20 20" }), _jsx("path", { d: "M5.782 5.782A7 7 0 0 0 9 19h8.5a4.5 4.5 0 0 0 1.307-.193" }), _jsx("path", { d: "M21.532 16.5A4.5 4.5 0 0 0 17.5 10h-1.79A7.008 7.008 0 0 0 10 5.07" })] }));
        case "eye":
            return (_jsxs("svg", { ...shared, children: [_jsx("path", { d: "M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" }), _jsx("circle", { cx: "12", cy: "12", r: "3" })] }));
        case "loader":
            return (_jsx("svg", { ...shared, children: _jsx("path", { d: "M21 12a9 9 0 1 1-6.219-8.56" }) }));
        case "rotate-ccw":
            return (_jsxs("svg", { ...shared, children: [_jsx("path", { d: "M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" }), _jsx("path", { d: "M3 3v5h5" })] }));
        case "x":
            return (_jsxs("svg", { ...shared, children: [_jsx("path", { d: "M18 6 6 18" }), _jsx("path", { d: "m6 6 12 12" })] }));
    }
}
