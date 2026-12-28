import type { OpsReportReceiptBlock } from "@opensecond/api-types";
import type { HostUiBridge } from "@opensecond/client-kernel";
import type { CSSProperties, ReactNode } from "react";
import type { OpsOutboxEntry } from "../model.js";
import { OpsIcon } from "./icons.js";
import { OPS_DESKTOP_TOKENS } from "./theme.js";

export interface OpsReportReceiptPillProps {
  receipt?: OpsReportReceiptBlock | null;
  localEntry?: OpsOutboxEntry | null;
  serverUnreachable?: boolean;
  align?: "start" | "end";
  ui?: Pick<HostUiBridge, "notify">;
  onJumpToMessage?: (roomId: number, messageId: number) => Promise<boolean>;
  onOpenReview?: () => void;
  onRetryLocal?: () => void;
}

function basePillStyle(align: "start" | "end", borderColor: string, color: string, interactive: boolean): CSSProperties {
  return {
    marginTop: OPS_DESKTOP_TOKENS.spaceXs,
    display: "inline-flex",
    height: 22,
    maxWidth: "100%",
    alignItems: "center",
    gap: 6,
    borderRadius: OPS_DESKTOP_TOKENS.radiusPill,
    border: `1px solid ${borderColor}`,
    background: OPS_DESKTOP_TOKENS.surfaceRaised,
    padding: "0 8px",
    fontSize: OPS_DESKTOP_TOKENS.fontMicro,
    fontWeight: 500,
    color,
    alignSelf: align === "end" ? "flex-end" : "flex-start",
    cursor: interactive ? "pointer" : "default",
    transition: `border-color ${OPS_DESKTOP_TOKENS.transitionFast}, color ${OPS_DESKTOP_TOKENS.transitionFast}`,
  };
}

/** Quiet Desktop receipt pill linking a reported message to `#ops` or showing local outbox state. */
export function OpsReportReceiptPill({
  receipt,
  localEntry,
  serverUnreachable = false,
  align = "start",
  ui,
  onJumpToMessage,
  onOpenReview,
  onRetryLocal,
}: OpsReportReceiptPillProps) {
  if (localEntry) {
    const targetName = localEntry.payload.targetRoomName || "ops";
    let label: string;
    let testId = `ops-local-pill-${localEntry.payload.messageId}`;
    let handleClick: (() => void) | undefined;
    let borderColor: string = OPS_DESKTOP_TOKENS.borderSubtle;
    let color: string = OPS_DESKTOP_TOKENS.textMuted;
    let ariaLabel: string | undefined;
    let showChevron = false;
    let leadingIcon: ReactNode;

    if (localEntry.status === "sending") {
      label = `Sending to #${targetName}`;
      leadingIcon = <OpsIcon name="loader" size={12} style={{ color: OPS_DESKTOP_TOKENS.textMuted }} />;
    } else if (localEntry.status === "pending") {
      label = serverUnreachable ? "Can't reach your server. It sends when it's back." : "Will send when you're back online";
      leadingIcon = <OpsIcon name="clock" size={12} style={{ color: OPS_DESKTOP_TOKENS.textFaint }} />;
    } else if (localEntry.status === "review") {
      label = "Review before sending";
      ariaLabel = localEntry.payload.reviewMessage ? `${label}. ${localEntry.payload.reviewMessage}` : label;
      borderColor = OPS_DESKTOP_TOKENS.warn;
      color = OPS_DESKTOP_TOKENS.text;
      testId = `ops-review-pill-${localEntry.payload.messageId}`;
      showChevron = true;
      handleClick = onOpenReview;
      leadingIcon = <OpsIcon name="eye" size={12} style={{ color: OPS_DESKTOP_TOKENS.text }} />;
    } else {
      label = "Didn't send. Try again";
      borderColor = OPS_DESKTOP_TOKENS.danger;
      color = OPS_DESKTOP_TOKENS.dangerText;
      testId = `ops-failed-pill-${localEntry.payload.messageId}`;
      handleClick = onRetryLocal;
      leadingIcon = <OpsIcon name="rotate-ccw" size={12} style={{ color: OPS_DESKTOP_TOKENS.dangerText }} />;
    }

    const content = (
      <>
        {leadingIcon}
        {localEntry.status === "failed" ? (
          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {"Didn't send. "}
            <span style={{ fontWeight: 600, textDecoration: "underline", textUnderlineOffset: "2px" }}>Try again</span>
          </span>
        ) : (
          <span
            style={{
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
              fontWeight: localEntry.status === "review" ? 600 : 500,
            }}
          >
            {label}
          </span>
        )}
        {showChevron && <OpsIcon name="chevron-right" size={12} style={{ color: OPS_DESKTOP_TOKENS.textFaint }} />}
      </>
    );

    if (handleClick) {
      return (
        <button
          type="button"
          data-testid={testId}
          data-status={localEntry.status}
          aria-label={ariaLabel}
          title={localEntry.payload.reviewMessage ?? localEntry.lastError ?? label}
          onClick={handleClick}
          style={basePillStyle(align, borderColor, color, true)}
        >
          {content}
        </button>
      );
    }

    return (
      <span data-testid={testId} data-status={localEntry.status} title={label} style={basePillStyle(align, borderColor, color, false)}>
        {content}
      </span>
    );
  }

  if (!receipt) return null;

  const label =
    receipt.status === "resolved"
      ? `Resolved in #${receipt.targetRoomName}`
      : receipt.status === "investigating"
        ? `Investigating in #${receipt.targetRoomName}`
        : `Reported to #${receipt.targetRoomName}`;
  const leadingIcon =
    receipt.status === "resolved" ? (
      <OpsIcon name="check" size={12} style={{ color: OPS_DESKTOP_TOKENS.success }} />
    ) : receipt.status === "investigating" ? (
      <span
        aria-hidden="true"
        style={{
          width: 6,
          height: 6,
          flexShrink: 0,
          borderRadius: OPS_DESKTOP_TOKENS.radiusPill,
          background: OPS_DESKTOP_TOKENS.accent,
        }}
      />
    ) : (
      <OpsIcon name="bug" size={12} style={{ color: OPS_DESKTOP_TOKENS.textMuted }} />
    );
  const title = receipt.resolution ? `${label} · ${receipt.resolution}` : `${label} (#${receipt.reportId})`;

  return (
    <button
      type="button"
      data-testid={`ops-receipt-pill-${receipt.reportId}`}
      data-status={receipt.status}
      title={title}
      onClick={() => {
        if (!onJumpToMessage) return;
        onJumpToMessage(receipt.targetRoomId, receipt.reportMessageId)
          .then((found) => {
            if (!found) ui?.notify({ title: "The message was deleted", tone: "neutral" });
          })
          .catch(() => undefined);
      }}
      style={basePillStyle(align, OPS_DESKTOP_TOKENS.borderSubtle, OPS_DESKTOP_TOKENS.textMuted, true)}
    >
      {leadingIcon}
      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{label}</span>
      <OpsIcon name="chevron-right" size={12} style={{ color: OPS_DESKTOP_TOKENS.textFaint }} />
    </button>
  );
}
