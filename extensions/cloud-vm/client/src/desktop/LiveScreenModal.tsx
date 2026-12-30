import type { CloudVmSnapshot } from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel";
import { type CSSProperties, useCallback, useEffect, useId, useRef } from "react";
import type { LiveScreenTransportCallbacks } from "../api.js";
import { formatScreenControlBadge } from "../model.js";
import { CloudVmIcon } from "./icons.js";
import { DESKTOP_TOKENS, badgeColorsForTone } from "./theme.js";
import { useLiveScreenSession } from "./useLiveScreenSession.js";

export interface LiveScreenModalProps extends LiveScreenTransportCallbacks {
  open: boolean;
  vm: CloudVmSnapshot | null;
  /** @deprecated Ignored; pass {@link LiveScreenTransportCallbacks} (e.g. from `@opensecond/ext-screen`). */
  http?: HostHttpClient | null;
  onOpenChange: (open: boolean) => void;
}

function pillStyle(bg: string, fg: string, border: string): CSSProperties {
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

function actionButtonStyle(variant: "primary" | "secondary" | "danger", disabled: boolean): CSSProperties {
  const palette =
    variant === "primary"
      ? { bg: DESKTOP_TOKENS.cta, fg: DESKTOP_TOKENS.ctaFg, border: "transparent" }
      : variant === "danger"
        ? { bg: DESKTOP_TOKENS.dangerSoft, fg: DESKTOP_TOKENS.dangerText, border: DESKTOP_TOKENS.danger }
        : { bg: DESKTOP_TOKENS.cardBg, fg: DESKTOP_TOKENS.text, border: DESKTOP_TOKENS.border };
  return {
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    height: "30px",
    padding: "0 10px",
    borderRadius: DESKTOP_TOKENS.radiusMd,
    border: `1px solid ${palette.border}`,
    background: palette.bg,
    color: palette.fg,
    fontSize: DESKTOP_TOKENS.fontCaption,
    fontWeight: 500,
    cursor: disabled ? "not-allowed" : "pointer",
    opacity: disabled ? 0.55 : 1,
    transition: `opacity ${DESKTOP_TOKENS.transitionFast}`,
  };
}

/** Pure React DOM modal for encrypted Selkies WebRTC Live Screen viewing and control arbitration. */
export function LiveScreenModal({
  open,
  vm,
  http = null,
  onOpenChange,
  createScreenSession,
  sendScreenSignal,
  takeoverScreenSession,
  handbackScreenSession,
  closeScreenSession,
}: LiveScreenModalProps) {
  const titleId = useId();
  const descId = useId();
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const screen = useLiveScreenSession(http, vm?.id ?? null, open && vm !== null, {
    ...(createScreenSession ? { createScreenSession } : {}),
    ...(sendScreenSignal ? { sendScreenSignal } : {}),
    ...(takeoverScreenSession ? { takeoverScreenSession } : {}),
    ...(handbackScreenSession ? { handbackScreenSession } : {}),
    ...(closeScreenSession ? { closeScreenSession } : {}),
  });

  const control = formatScreenControlBadge(screen.controlState);
  const controlColors = badgeColorsForTone(control.tone);
  const neutralColors = badgeColorsForTone("muted");
  const successColors = badgeColorsForTone("done");
  const ownerInControl = screen.controlState === "owner_in_control";

  useEffect(() => {
    if (videoRef.current && screen.remoteStream) {
      videoRef.current.srcObject = screen.remoteStream;
    }
  }, [screen.remoteStream]);

  const { disconnect } = screen;
  const handleDisconnect = useCallback(async () => {
    await disconnect();
    onOpenChange(false);
  }, [disconnect, onOpenChange]);

  useEffect(() => {
    if (!open || typeof window === "undefined") return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        handleDisconnect().catch(() => undefined);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [handleDisconnect, open]);

  if (!open) return null;

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 50,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: DESKTOP_TOKENS.spaceLg,
        background: DESKTOP_TOKENS.scrim,
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          handleDisconnect().catch(() => undefined);
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        style={{
          width: "100%",
          maxWidth: "760px",
          maxHeight: "calc(100vh - 32px)",
          overflowY: "auto",
          borderRadius: DESKTOP_TOKENS.radiusLg,
          border: `1px solid ${DESKTOP_TOKENS.border}`,
          background: DESKTOP_TOKENS.cardBg,
          color: DESKTOP_TOKENS.text,
          padding: DESKTOP_TOKENS.spaceLg,
          boxShadow: "0 20px 48px rgba(0, 0, 0, 0.24)",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "space-between",
            gap: DESKTOP_TOKENS.spaceMd,
            marginBottom: DESKTOP_TOKENS.spaceMd,
          }}
        >
          <div style={{ minWidth: 0 }}>
            <h2
              id={titleId}
              style={{
                margin: 0,
                fontSize: DESKTOP_TOKENS.fontTitle,
                fontWeight: 600,
                color: DESKTOP_TOKENS.text,
              }}
            >
              {vm ? `Live Screen · ${vm.hostname}` : "Live Screen"}
            </h2>
            <p
              id={descId}
              style={{
                margin: `${DESKTOP_TOKENS.spaceXs} 0 0`,
                fontSize: DESKTOP_TOKENS.fontCaption,
                lineHeight: DESKTOP_TOKENS.lineCaption,
                color: DESKTOP_TOKENS.textMuted,
              }}
            >
              Encrypted Selkies WebRTC stream bound to loopback or Unix socket with single-use viewer token authentication.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close"
            onClick={() => {
              handleDisconnect().catch(() => undefined);
            }}
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              width: 28,
              height: 28,
              borderRadius: DESKTOP_TOKENS.radiusSm,
              border: "none",
              background: "transparent",
              color: DESKTOP_TOKENS.textMuted,
              cursor: "pointer",
            }}
          >
            <CloudVmIcon name="x" size={16} />
          </button>
        </div>

        <div data-testid="live-screen-modal" style={{ display: "flex", flexDirection: "column", gap: DESKTOP_TOKENS.spaceMd }}>
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: DESKTOP_TOKENS.spaceSm,
            }}
          >
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: DESKTOP_TOKENS.spaceSm }}>
              <span data-testid="live-screen-control-badge" style={pillStyle(controlColors.bg, controlColors.fg, controlColors.border)}>
                <span
                  aria-hidden="true"
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: DESKTOP_TOKENS.radiusPill,
                    background: controlColors.dot,
                    flexShrink: 0,
                  }}
                />
                <span>{control.label}</span>
              </span>
              <span style={pillStyle(neutralColors.bg, neutralColors.fg, neutralColors.border)}>Zero open ports</span>
              {screen.tokenRedeemed && (
                <span style={pillStyle(successColors.bg, successColors.fg, successColors.border)}>Single-use token redeemed</span>
              )}
              {screen.answerReceived && (
                <span style={pillStyle(neutralColors.bg, neutralColors.fg, neutralColors.border)}>WebRTC signaled</span>
              )}
            </div>
            <span
              style={{
                fontFamily: DESKTOP_TOKENS.monoFont,
                fontSize: DESKTOP_TOKENS.fontCaption,
                color: DESKTOP_TOKENS.textMuted,
              }}
            >
              {screen.session?.displayBind ?? vm?.displayBind ?? "127.0.0.1:8080"}
            </span>
          </div>

          <div
            style={{
              position: "relative",
              display: "flex",
              minHeight: 280,
              alignItems: "center",
              justifyContent: "center",
              overflow: "hidden",
              borderRadius: DESKTOP_TOKENS.radiusLg,
              border: `1px solid ${DESKTOP_TOKENS.borderSubtle}`,
              background: DESKTOP_TOKENS.bg,
            }}
          >
            <video ref={videoRef} autoPlay playsInline muted style={{ width: "100%", height: "100%", objectFit: "contain" }} />
            {!screen.remoteStream && (
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: DESKTOP_TOKENS.spaceSm,
                  padding: `0 ${DESKTOP_TOKENS.spaceXl}`,
                  textAlign: "center",
                }}
              >
                <CloudVmIcon name="monitor" size={28} style={{ color: DESKTOP_TOKENS.textMuted }} />
                <p
                  style={{
                    margin: 0,
                    fontSize: DESKTOP_TOKENS.fontBody,
                    fontWeight: 500,
                    color: DESKTOP_TOKENS.text,
                  }}
                >
                  {screen.status === "connecting"
                    ? "Establishing Selkies signaling handshake…"
                    : screen.status === "connected"
                      ? "Connected via Selkies WebRTC"
                      : screen.status === "error"
                        ? "Live Screen unavailable"
                        : "Disconnected"}
                </p>
                <p
                  style={{
                    margin: 0,
                    fontSize: DESKTOP_TOKENS.fontCaption,
                    color: DESKTOP_TOKENS.textMuted,
                  }}
                >
                  {screen.error ??
                    (screen.status === "connected"
                      ? "Take over anytime to preempt agent input immediately."
                      : "Waiting for display sidecar stream.")}
                </p>
              </div>
            )}
          </div>

          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: DESKTOP_TOKENS.spaceSm,
              paddingTop: DESKTOP_TOKENS.spaceXs,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: DESKTOP_TOKENS.spaceSm }}>
              {!ownerInControl ? (
                <button
                  type="button"
                  data-testid="live-screen-takeover-btn"
                  disabled={screen.busy || screen.status !== "connected"}
                  style={actionButtonStyle("primary", screen.busy || screen.status !== "connected")}
                  onClick={() => {
                    screen.takeOver().catch(() => undefined);
                  }}
                >
                  <CloudVmIcon name="hand" size={14} />
                  <span>Take over</span>
                </button>
              ) : (
                <button
                  type="button"
                  data-testid="live-screen-handback-btn"
                  disabled={screen.busy || screen.status !== "connected"}
                  style={actionButtonStyle("secondary", screen.busy || screen.status !== "connected")}
                  onClick={() => {
                    screen.handBack().catch(() => undefined);
                  }}
                >
                  <CloudVmIcon name="undo" size={14} />
                  <span>Hand back</span>
                </button>
              )}
            </div>
            <button
              type="button"
              data-testid="live-screen-disconnect-btn"
              style={actionButtonStyle("danger", false)}
              onClick={() => {
                handleDisconnect().catch(() => undefined);
              }}
            >
              <CloudVmIcon name="x" size={14} />
              <span>Disconnect</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
