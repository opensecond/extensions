import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { LIGHT_COLORS, RADII, SPACING, TYPOGRAPHY } from "@opensecond/design-tokens";
import { DEMO_SEAT_ROWS } from "../model.js";
const PAGE_STYLE = {
    flex: "1 1 0%",
    minHeight: 0,
    display: "flex",
    gap: 26,
    padding: "22px 26px",
    overflow: "hidden",
    backgroundColor: LIGHT_COLORS.surfaceL2,
    color: LIGHT_COLORS.textPrimary,
    fontSize: TYPOGRAPHY.body.fontSize,
};
const AISLE_STYLE = {
    width: 18,
    flexShrink: 0,
};
/** Demo airline seat-selection page displayed inside the Live Browser card when `?demo=1` is enabled. */
export function BrowserDemoPage() {
    return (_jsxs("div", { style: PAGE_STYLE, "data-testid": "browser-demo-page", "aria-label": "Choose your seat, airline.example.com", children: [_jsxs("div", { style: { flex: "1 1 0%", minWidth: 0 }, children: [_jsx("div", { style: { fontSize: 17, fontWeight: 600, letterSpacing: "-0.02em" }, children: "Choose your seat" }), _jsx("div", { style: { fontSize: TYPOGRAPHY.caption.fontSize + 1, color: LIGHT_COLORS.textSecondary, marginTop: 2 }, children: "Seattle (SEA) \u2192 Toronto (YYZ) \u00B7 Fri, Jan 8 \u00B7 7:05 AM \u2013 2:41 PM \u00B7 Nonstop" }), _jsx("div", { "aria-hidden": "true", style: {
                            display: "flex",
                            gap: 6,
                            alignItems: "center",
                            margin: "16px 0 8px 28px",
                            fontSize: TYPOGRAPHY.micro.fontSize,
                            fontWeight: 600,
                            color: LIGHT_COLORS.textSecondary,
                        }, children: "ABC DEF".split("").map((col, i) => col === " " ? (_jsx("span", { style: AISLE_STYLE }, i)) : (_jsx("span", { style: { width: 26, textAlign: "center" }, children: col }, i))) }), _jsx("div", { style: { display: "grid", gap: 7 }, children: DEMO_SEAT_ROWS.map(([rowNumber, seats]) => (_jsxs("div", { style: { display: "flex", gap: 6, alignItems: "center" }, children: [_jsx("span", { style: {
                                        width: 22,
                                        fontSize: TYPOGRAPHY.micro.fontSize,
                                        fontWeight: 500,
                                        color: LIGHT_COLORS.textSecondary,
                                        textAlign: "center",
                                    }, children: rowNumber }), seats.split("").map((seat, i) => {
                                    if (seat === " ")
                                        return _jsx("span", { style: AISLE_STYLE }, i);
                                    const taken = seat === "x";
                                    const mine = seat === "S";
                                    return (_jsx("span", { style: {
                                            position: "relative",
                                            width: 26,
                                            height: 24,
                                            borderRadius: RADII.sm,
                                            border: taken
                                                ? "1.5px solid transparent"
                                                : mine
                                                    ? `1.5px solid ${LIGHT_COLORS.textPrimary}`
                                                    : `1.5px solid ${LIGHT_COLORS.borderDefault}`,
                                            backgroundColor: mine ? LIGHT_COLORS.textPrimary : taken ? LIGHT_COLORS.selectedBg : LIGHT_COLORS.surfaceL2,
                                        }, children: mine && (_jsx("i", { "aria-hidden": "true", style: {
                                                position: "absolute",
                                                left: 14,
                                                top: 12,
                                                width: 26,
                                                height: 26,
                                                borderRadius: RADII.full,
                                                border: `2px solid ${LIGHT_COLORS.textPrimary}`,
                                                backgroundColor: "rgba(255, 184, 77, 0.35)",
                                            } })) }, i));
                                })] }, rowNumber))) })] }), _jsxs("div", { style: { width: 206, flexShrink: 0, display: "grid", gap: 10, alignContent: "start" }, children: [_jsxs("div", { style: {
                            border: `1px solid ${LIGHT_COLORS.borderLight}`,
                            borderRadius: 12,
                            padding: `${SPACING.md}px 14px`,
                        }, children: [_jsx("small", { style: { display: "block", fontSize: TYPOGRAPHY.caption.fontSize, color: LIGHT_COLORS.textSecondary }, children: "Your seat" }), _jsx("div", { style: { fontSize: 15, fontWeight: 600 }, children: "14C \u00B7 Aisle" }), _jsx("small", { style: { display: "block", fontSize: TYPOGRAPHY.caption.fontSize, color: LIGHT_COLORS.textSecondary }, children: "Main cabin \u00B7 no extra fee" })] }), _jsxs("div", { style: {
                            border: `1px solid ${LIGHT_COLORS.borderLight}`,
                            borderRadius: 12,
                            padding: `${SPACING.md}px 14px`,
                            display: "grid",
                            gap: 6,
                            fontSize: TYPOGRAPHY.body.fontSize,
                        }, children: [_jsxs("div", { style: { display: "flex", justifyContent: "space-between" }, children: [_jsx("span", { children: "Fare" }), _jsx("b", { children: "$221.00" })] }), _jsxs("div", { style: { display: "flex", justifyContent: "space-between" }, children: [_jsx("span", { children: "Taxes & fees" }), _jsx("b", { children: "$27.00" })] }), _jsx("hr", { style: { border: 0, height: 1, backgroundColor: LIGHT_COLORS.borderDefault, margin: "2px 0" } }), _jsxs("div", { style: { display: "flex", justifyContent: "space-between" }, children: [_jsx("span", { children: "Total" }), _jsx("b", { children: "$248.00 USD" })] })] }), _jsx("div", { style: {
                            height: 38,
                            borderRadius: RADII.full,
                            backgroundColor: LIGHT_COLORS.textPrimary,
                            color: LIGHT_COLORS.surfaceL2,
                            display: "grid",
                            placeItems: "center",
                            fontSize: TYPOGRAPHY.body.fontSize,
                            fontWeight: 600,
                        }, children: "Continue to payment" })] })] }));
}
export default BrowserDemoPage;
