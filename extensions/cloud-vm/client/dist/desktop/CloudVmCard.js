import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { canSleepCloudVm, canWakeCloudVm, formatCloudVmStatus } from "../model.js";
import { CloudVmIcon } from "./icons.js";
import { DESKTOP_TOKENS, badgeColorsForTone } from "./theme.js";
const cardStyle = {
    border: `1px solid ${DESKTOP_TOKENS.borderSubtle}`,
    borderRadius: DESKTOP_TOKENS.radiusLg,
    background: DESKTOP_TOKENS.surfaceRaised,
    padding: `${DESKTOP_TOKENS.spaceMd} ${DESKTOP_TOKENS.spaceLg}`,
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: DESKTOP_TOKENS.spaceMd,
};
function badgeStyle(bg, fg, border) {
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
function buttonStyle(variant, disabled) {
    return {
        display: "inline-flex",
        alignItems: "center",
        gap: "6px",
        height: "30px",
        padding: "0 10px",
        borderRadius: DESKTOP_TOKENS.radiusMd,
        border: variant === "primary" ? "1px solid transparent" : `1px solid ${DESKTOP_TOKENS.border}`,
        background: variant === "primary" ? DESKTOP_TOKENS.cta : DESKTOP_TOKENS.cardBg,
        color: variant === "primary" ? DESKTOP_TOKENS.ctaFg : DESKTOP_TOKENS.text,
        fontSize: DESKTOP_TOKENS.fontCaption,
        fontWeight: 500,
        cursor: disabled ? "not-allowed" : "pointer",
        opacity: disabled ? 0.55 : 1,
        transition: `opacity ${DESKTOP_TOKENS.transitionFast}, border-color ${DESKTOP_TOKENS.transitionFast}`,
    };
}
/** Pure React DOM Cloud VM status and action card styled with design token CSS variables. */
export function CloudVmCard({ vm, busy = false, onWake, onSleep, onOpenScreen }) {
    const status = formatCloudVmStatus(vm.state);
    const statusColors = badgeColorsForTone(status.tone);
    const neutralColors = badgeColorsForTone("muted");
    const canWake = canWakeCloudVm(vm.state);
    const canSleep = canSleepCloudVm(vm.state);
    return (_jsxs("div", { "data-testid": `cloud-vm-card-${vm.id}`, style: { ...cardStyle, padding: `${DESKTOP_TOKENS.spaceMd} ${DESKTOP_TOKENS.spaceLg}` }, children: [_jsxs("div", { style: { minWidth: 0, flex: "1 1 220px" }, children: [_jsxs("div", { style: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: DESKTOP_TOKENS.spaceSm }, children: [_jsx("span", { style: {
                                    fontFamily: DESKTOP_TOKENS.monoFont,
                                    fontSize: DESKTOP_TOKENS.fontBody,
                                    fontWeight: 500,
                                    color: DESKTOP_TOKENS.text,
                                }, children: vm.hostname }), _jsxs("span", { "data-testid": `cloud-vm-state-${vm.id}`, style: badgeStyle(statusColors.bg, statusColors.fg, statusColors.border), children: [_jsx("span", { "aria-hidden": "true", style: {
                                            width: 6,
                                            height: 6,
                                            borderRadius: DESKTOP_TOKENS.radiusPill,
                                            background: statusColors.dot,
                                            flexShrink: 0,
                                        } }), _jsx("span", { children: status.label })] }), vm.zeroOpenPorts && (_jsxs("span", { style: badgeStyle(neutralColors.bg, neutralColors.fg, neutralColors.border), children: [_jsx(CloudVmIcon, { name: "shield-check", size: 12 }), _jsx("span", { children: "Zero open ports" })] }))] }), _jsxs("div", { style: {
                            marginTop: DESKTOP_TOKENS.spaceXs,
                            display: "flex",
                            flexWrap: "wrap",
                            alignItems: "center",
                            gap: DESKTOP_TOKENS.spaceSm,
                            fontSize: DESKTOP_TOKENS.fontCaption,
                            lineHeight: DESKTOP_TOKENS.lineCaption,
                            color: DESKTOP_TOKENS.textMuted,
                        }, children: [_jsx("span", { children: vm.encryptionMode.replace(/_/g, " ") }), _jsx("span", { "aria-hidden": "true", children: "\u00B7" }), _jsx("span", { children: vm.activeViewers === 1 ? "1 viewer" : `${vm.activeViewers} viewers` }), vm.hasDisplay && vm.displayBind && (_jsxs(_Fragment, { children: [_jsx("span", { "aria-hidden": "true", children: "\u00B7" }), _jsx("span", { style: { fontFamily: DESKTOP_TOKENS.monoFont }, children: vm.displayBind })] }))] })] }), _jsxs("div", { style: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: DESKTOP_TOKENS.spaceSm }, children: [canWake && (_jsxs("button", { type: "button", "data-testid": `cloud-vm-wake-${vm.id}`, disabled: busy, style: buttonStyle("secondary", busy), onClick: () => onWake(vm.id), children: [_jsx(CloudVmIcon, { name: "play", size: 14 }), _jsx("span", { children: "Wake" })] })), canSleep && (_jsxs("button", { type: "button", "data-testid": `cloud-vm-sleep-${vm.id}`, disabled: busy, style: buttonStyle("secondary", busy), onClick: () => onSleep(vm.id, "hibernate"), children: [_jsx(CloudVmIcon, { name: "moon", size: 14 }), _jsx("span", { children: "Sleep" })] })), vm.hasDisplay && (_jsxs("button", { type: "button", "data-testid": `cloud-vm-screen-${vm.id}`, disabled: busy, style: buttonStyle("primary", busy), onClick: () => onOpenScreen(vm), children: [_jsx(CloudVmIcon, { name: "monitor", size: 14 }), _jsx("span", { children: "Live Screen" })] }))] })] }));
}
