import type { CloudVmSnapshot } from "@opensecond/api-types";
import type { CSSProperties } from "react";
import { canSleepCloudVm, canWakeCloudVm, formatCloudVmStatus } from "../model.js";
import { CloudVmIcon } from "./icons.js";
import { DESKTOP_TOKENS, badgeColorsForTone } from "./theme.js";

export interface CloudVmCardProps {
  vm: CloudVmSnapshot;
  busy?: boolean;
  onWake: (id: string) => void;
  onSleep: (id: string, mode: "display" | "hibernate") => void;
  onOpenScreen: (vm: CloudVmSnapshot) => void;
}

const cardStyle: CSSProperties = {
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

function badgeStyle(bg: string, fg: string, border: string): CSSProperties {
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

function buttonStyle(variant: "primary" | "secondary", disabled: boolean): CSSProperties {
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
export function CloudVmCard({ vm, busy = false, onWake, onSleep, onOpenScreen }: CloudVmCardProps) {
  const status = formatCloudVmStatus(vm.state);
  const statusColors = badgeColorsForTone(status.tone);
  const neutralColors = badgeColorsForTone("muted");
  const canWake = canWakeCloudVm(vm.state);
  const canSleep = canSleepCloudVm(vm.state);

  return (
    <div data-testid={`cloud-vm-card-${vm.id}`} style={{ ...cardStyle, padding: `${DESKTOP_TOKENS.spaceMd} ${DESKTOP_TOKENS.spaceLg}` }}>
      <div style={{ minWidth: 0, flex: "1 1 220px" }}>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: DESKTOP_TOKENS.spaceSm }}>
          <span
            style={{
              fontFamily: DESKTOP_TOKENS.monoFont,
              fontSize: DESKTOP_TOKENS.fontBody,
              fontWeight: 500,
              color: DESKTOP_TOKENS.text,
            }}
          >
            {vm.hostname}
          </span>
          <span data-testid={`cloud-vm-state-${vm.id}`} style={badgeStyle(statusColors.bg, statusColors.fg, statusColors.border)}>
            <span
              aria-hidden="true"
              style={{
                width: 6,
                height: 6,
                borderRadius: DESKTOP_TOKENS.radiusPill,
                background: statusColors.dot,
                flexShrink: 0,
              }}
            />
            <span>{status.label}</span>
          </span>
          {vm.zeroOpenPorts && (
            <span style={badgeStyle(neutralColors.bg, neutralColors.fg, neutralColors.border)}>
              <CloudVmIcon name="shield-check" size={12} />
              <span>Zero open ports</span>
            </span>
          )}
        </div>
        <div
          style={{
            marginTop: DESKTOP_TOKENS.spaceXs,
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            gap: DESKTOP_TOKENS.spaceSm,
            fontSize: DESKTOP_TOKENS.fontCaption,
            lineHeight: DESKTOP_TOKENS.lineCaption,
            color: DESKTOP_TOKENS.textMuted,
          }}
        >
          <span>{vm.encryptionMode.replace(/_/g, " ")}</span>
          <span aria-hidden="true">·</span>
          <span>{vm.activeViewers === 1 ? "1 viewer" : `${vm.activeViewers} viewers`}</span>
          {vm.hasDisplay && vm.displayBind && (
            <>
              <span aria-hidden="true">·</span>
              <span style={{ fontFamily: DESKTOP_TOKENS.monoFont }}>{vm.displayBind}</span>
            </>
          )}
        </div>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: DESKTOP_TOKENS.spaceSm }}>
        {canWake && (
          <button
            type="button"
            data-testid={`cloud-vm-wake-${vm.id}`}
            disabled={busy}
            style={buttonStyle("secondary", busy)}
            onClick={() => onWake(vm.id)}
          >
            <CloudVmIcon name="play" size={14} />
            <span>Wake</span>
          </button>
        )}
        {canSleep && (
          <button
            type="button"
            data-testid={`cloud-vm-sleep-${vm.id}`}
            disabled={busy}
            style={buttonStyle("secondary", busy)}
            onClick={() => onSleep(vm.id, "hibernate")}
          >
            <CloudVmIcon name="moon" size={14} />
            <span>Sleep</span>
          </button>
        )}
        {vm.hasDisplay && (
          <button
            type="button"
            data-testid={`cloud-vm-screen-${vm.id}`}
            disabled={busy}
            style={buttonStyle("primary", busy)}
            onClick={() => onOpenScreen(vm)}
          >
            <CloudVmIcon name="monitor" size={14} />
            <span>Live Screen</span>
          </button>
        )}
      </div>
    </div>
  );
}
