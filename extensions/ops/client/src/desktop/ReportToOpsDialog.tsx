import type {
  ChatMsg,
  CreateOpsReportRequest,
  CreateOpsReportResponse,
  OpsClientTelemetry,
  OpsReportPreviewResponse,
} from "@opensecond/api-types";
import type { HostHttpClient, HostUiBridge } from "@opensecond/client-kernel";
import { type CSSProperties, useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { createOpsExtensionClient } from "../api.js";
import {
  OPS_REPORT_DIGEST_VERSION,
  OPS_REPORT_NOTE_MAX_CHARS,
  buildOpsDetailChips,
  createClientReportId,
  extractOpsErrorInfo,
  formatOpsTime,
  opsMismatchParts,
  opsStatusLabel,
  truncateOpsTarget,
  type OpsDigestBridge,
  type OpsOutboxEntry,
  type OpsOutboxPayload,
  type OpsReviewReason,
} from "../model.js";
import { OpsIcon } from "./icons.js";
import { OPS_DESKTOP_TOKENS } from "./theme.js";

export type OpsConnectionMode = "live" | "preview" | "no_internet" | "offline" | "degraded";

export interface ReportToOpsDialogProps {
  message: ChatMsg | null;
  roomId?: number;
  roomName?: string;
  spaceName?: string;
  localEntry?: OpsOutboxEntry | null;
  previousReportId?: number | null;
  connectionMode: OpsConnectionMode;
  activeRoomId?: number;
  ownerName?: string | null;
  http?: HostHttpClient | null;
  ui?: Pick<HostUiBridge, "notify">;
  digest: OpsDigestBridge;
  telemetry?: OpsClientTelemetry | null;
  appVersion?: string;
  collectTelemetry?: (connectionMode: OpsConnectionMode, appVersion?: string) => OpsClientTelemetry;
  previewReport?: (messageId: number) => Promise<OpsReportPreviewResponse>;
  createReport?: (request: CreateOpsReportRequest) => Promise<CreateOpsReportResponse>;
  onJumpToMessage?: (roomId: number, messageId: number) => Promise<boolean>;
  onReportSent?: (roomId: number, messageId: number, response: CreateOpsReportResponse) => void;
  onEnqueueOffline?: (payload: OpsOutboxPayload) => void;
  onUpdateAndResendOffline?: (messageId: number, payload: OpsOutboxPayload) => void;
  onDiscardOffline?: (messageId: number) => void;
  onHoldReport?: (messageId: number, held: boolean) => void;
  onDrainOutbox?: () => Promise<void> | void;
  onClose: () => void;
}

function defaultDesktopTelemetry(connectionMode: OpsConnectionMode, appVersion?: string): OpsClientTelemetry {
  const networkState =
    connectionMode === "no_internet"
      ? "no_internet"
      : connectionMode === "offline"
        ? "offline"
        : connectionMode === "degraded"
          ? "degraded"
          : "online";
  const transport = connectionMode === "preview" ? "preview" : "direct";
  return {
    ...(appVersion ? { appVersion } : {}),
    networkState,
    transport,
  };
}

function dialogButtonStyle(variant: "primary" | "secondary" | "ghost" | "danger", disabled: boolean): CSSProperties {
  const palette =
    variant === "primary"
      ? { bg: OPS_DESKTOP_TOKENS.cta, fg: OPS_DESKTOP_TOKENS.ctaFg, border: "transparent" }
      : variant === "danger"
        ? { bg: OPS_DESKTOP_TOKENS.dangerSoft, fg: OPS_DESKTOP_TOKENS.dangerText, border: OPS_DESKTOP_TOKENS.danger }
        : variant === "secondary"
          ? { bg: OPS_DESKTOP_TOKENS.cardBg, fg: OPS_DESKTOP_TOKENS.text, border: OPS_DESKTOP_TOKENS.border }
          : { bg: "transparent", fg: OPS_DESKTOP_TOKENS.textMuted, border: "transparent" };
  return {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    height: 32,
    padding: "0 12px",
    borderRadius: OPS_DESKTOP_TOKENS.radiusMd,
    border: `1px solid ${palette.border}`,
    background: palette.bg,
    color: palette.fg,
    fontSize: OPS_DESKTOP_TOKENS.fontCaption,
    fontWeight: 500,
    cursor: disabled ? "not-allowed" : "pointer",
    opacity: disabled ? 0.55 : 1,
    transition: `opacity ${OPS_DESKTOP_TOKENS.transitionFast}`,
  };
}

/** Pure React DOM confirmation dialog showing exact content sent to `#ops`, expandable detail chips, offline queue, and 409 review UX. */
export function ReportToOpsDialog({
  message,
  roomId,
  roomName,
  spaceName,
  localEntry,
  previousReportId,
  connectionMode,
  activeRoomId,
  ownerName,
  http = null,
  ui,
  digest,
  telemetry: injectedTelemetry = null,
  appVersion,
  collectTelemetry,
  previewReport,
  createReport,
  onJumpToMessage,
  onReportSent,
  onEnqueueOffline,
  onUpdateAndResendOffline,
  onDiscardOffline,
  onHoldReport,
  onDrainOutbox,
  onClose,
}: ReportToOpsDialogProps) {
  const titleId = useId();
  const descId = useId();
  const isOffline = connectionMode === "no_internet" || connectionMode === "offline";
  const serverUnreachable = connectionMode === "offline";
  const noteMaxChars = digest.noteMaxChars ?? OPS_REPORT_NOTE_MAX_CHARS;
  const digestVersion = digest.digestVersion ?? OPS_REPORT_DIGEST_VERSION;

  const [preview, setPreview] = useState<OpsReportPreviewResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [note, setNote] = useState("");
  const [includeContext, setIncludeContext] = useState(false);
  const [expandedChipId, setExpandedChipId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sendFailed, setSendFailed] = useState(false);
  const [mismatchReason, setMismatchReason] = useState<OpsReviewReason | null>(null);
  const [isDeleted, setIsDeleted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [clientReportId, setClientReportId] = useState("");
  const [clientReportedAt, setClientReportedAt] = useState("");
  const [telemetry, setTelemetry] = useState<OpsClientTelemetry | null>(null);

  const sendBtnRef = useRef<HTMLButtonElement | null>(null);
  const prevOfflineRef = useRef(isOffline);
  const attemptedSendRef = useRef(false);
  const connectionModeRef = useRef(connectionMode);
  connectionModeRef.current = connectionMode;
  const httpRef = useRef(http);
  httpRef.current = http;
  const uiRef = useRef(ui);
  uiRef.current = ui;
  const previewReportRef = useRef(previewReport);
  previewReportRef.current = previewReport;
  const createReportRef = useRef(createReport);
  createReportRef.current = createReport;
  const collectTelemetryRef = useRef(collectTelemetry);
  collectTelemetryRef.current = collectTelemetry;
  const onHoldReportRef = useRef(onHoldReport);
  onHoldReportRef.current = onHoldReport;
  const onDrainOutboxRef = useRef(onDrainOutbox);
  onDrainOutboxRef.current = onDrainOutbox;

  const loadPreview = useCallback(async (msgId: number) => {
    const mode = connectionModeRef.current;
    const override = previewReportRef.current;
    const currentHttp = httpRef.current;
    if ((!override && !currentHttp) || mode === "preview" || mode === "no_internet" || mode === "offline") {
      setPreview(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const next = override ? await override(msgId) : await createOpsExtensionClient(currentHttp!).previewReport(msgId);
      setPreview(next);
      setIsDeleted(false);
    } catch (err) {
      setPreview(null);
      const info = extractOpsErrorInfo(err);
      if (info.status === 404) {
        setIsDeleted(true);
        setMismatchReason("message_deleted");
      } else {
        setError(info.message || "Could not load report details. Try again.");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!message) return;
    const reviewPreview =
      localEntry?.payload.reviewPayload && typeof localEntry.payload.reviewPayload === "object"
        ? ((localEntry.payload.reviewPayload as { preview?: OpsReportPreviewResponse }).preview ?? null)
        : null;
    setPreview(reviewPreview);
    setNote(digest.clipUnicodeChars(localEntry?.payload.note ?? "", noteMaxChars));
    const offlineNow = connectionModeRef.current === "no_internet" || connectionModeRef.current === "offline";
    setIncludeContext(!offlineNow ? Boolean(localEntry?.payload.includeContext) : false);
    setExpandedChipId(null);
    setSubmitting(false);
    setSendFailed(false);
    attemptedSendRef.current = localEntry?.status === "failed";
    setMismatchReason(localEntry?.payload.reviewReason ?? null);
    setIsDeleted(localEntry?.payload.reviewReason === "message_deleted");
    setError(null);
    setClientReportId(localEntry?.payload.clientReportId ?? createClientReportId());
    setClientReportedAt(localEntry?.payload.clientReportedAt ?? new Date().toISOString());
    const collect = collectTelemetryRef.current ?? defaultDesktopTelemetry;
    setTelemetry(localEntry?.payload.telemetry ?? injectedTelemetry ?? collect(connectionModeRef.current, appVersion));
    prevOfflineRef.current = offlineNow;
    if (!offlineNow && localEntry?.payload.reviewReason !== "message_deleted" && !reviewPreview) {
      loadPreview(message.id).catch(() => undefined);
    } else {
      setLoading(false);
    }
  }, [appVersion, digest, injectedTelemetry, loadPreview, localEntry, message, noteMaxChars]);

  const heldMessageId = localEntry ? (message?.id ?? null) : null;
  useEffect(() => {
    if (heldMessageId == null) return;
    onHoldReportRef.current?.(heldMessageId, true);
    return () => {
      onHoldReportRef.current?.(heldMessageId, false);
      const drain = onDrainOutboxRef.current?.();
      if (drain) {
        drain.catch(() => undefined);
      }
    };
  }, [heldMessageId]);

  useEffect(() => {
    if (!message) return;
    const wasOffline = prevOfflineRef.current;
    prevOfflineRef.current = isOffline;
    if (!localEntry?.payload.telemetry) {
      const collect = collectTelemetryRef.current ?? defaultDesktopTelemetry;
      setTelemetry(injectedTelemetry ?? collect(connectionMode, appVersion));
    }
    if (isOffline) {
      setIncludeContext(false);
    } else if (wasOffline && !isDeleted) {
      loadPreview(message.id).catch(() => undefined);
    }
  }, [appVersion, connectionMode, injectedTelemetry, isDeleted, isOffline, loadPreview, localEntry?.payload.telemetry, message]);

  useEffect(() => {
    if (!message || typeof window === "undefined") return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !submitting) {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [message, onClose, submitting]);

  const existing = preview?.existingReport ?? null;
  const resolvedPreviousId =
    previousReportId ?? localEntry?.payload.previousReportId ?? (existing?.status === "resolved" ? existing.reportId : undefined);
  const isActiveExisting = existing !== null && existing.status !== "resolved" && !localEntry;
  const targetRoomName = preview?.targetRoomName ?? localEntry?.payload.targetRoomName ?? "ops";
  const targetLabel = `#${targetRoomName}`;
  const sendCtaLabel = `Send to #${truncateOpsTarget(targetRoomName)}`;
  const contextItems = !isOffline ? (preview?.context ?? []) : [];
  const authorKind = preview ? digest.opsDigestAuthorKindFromSource(preview.source.authorKind) : message?.mine ? "human" : "agent";
  const excerpt = preview?.source.excerpt ?? message?.text ?? "";
  const messageChanged = mismatchReason === "message_changed" || mismatchReason === "message_redacted";
  const detailsChanged = mismatchReason === "details_changed" || mismatchReason === "version_mismatch";
  const noteChars = Array.from(note).length;

  const chips = useMemo(
    () =>
      buildOpsDetailChips({
        source: preview?.source ?? null,
        roomName,
        spaceName,
        messageId: message?.id ?? null,
        messageAt: message?.at ?? null,
        runtime: isOffline ? null : (preview?.runtime ?? null),
        linked: isOffline ? null : (preview?.linked ?? null),
        telemetry,
      }),
    [isOffline, message?.at, message?.id, preview, roomName, spaceName, telemetry],
  );
  const expandedChip = chips.find((chip) => chip.id === expandedChipId) ?? null;

  useEffect(() => {
    if (!message || !mismatchReason || submitting || loading || isDeleted) return;
    const btn = sendBtnRef.current;
    if (btn && !btn.disabled) btn.focus();
  }, [isDeleted, loading, message, mismatchReason, submitting]);

  if (!message) return null;

  const openExisting = () => {
    if (!existing) return;
    onClose();
    if (!onJumpToMessage) return;
    onJumpToMessage(existing.targetRoomId, existing.reportMessageId)
      .then((found) => {
        if (!found) uiRef.current?.notify({ title: "The message was deleted", tone: "neutral" });
      })
      .catch(() => undefined);
  };

  const handleDiscard = () => {
    if (localEntry) {
      onDiscardOffline?.(message.id);
    }
    uiRef.current?.notify({ title: "Report discarded", tone: "neutral" });
    onClose();
  };

  const handleSubmit = async (overridePrevId?: number) => {
    if (submitting || isDeleted) return;
    const cleanNote = digest.clipUnicodeChars(digest.trimOpsWhitespace(note), noteMaxChars);
    const effectiveIncludeContext = !isOffline && includeContext && contextItems.length > 0;
    const digestCtx = effectiveIncludeContext ? contextItems.map((c) => ({ id: c.messageId, text: c.excerpt })) : [];
    const listVersion = preview?.digestVersion ?? digestVersion;
    const previewDigest = digest.computeOpsReportDigest({
      listVersion,
      authorKind,
      messageId: message.id,
      messageExcerpt: excerpt,
      note: cleanNote || null,
      includeContext: effectiveIncludeContext,
      context: digestCtx,
    });
    const excerptDigest = digest.computeOpsExcerptDigest(excerpt);
    const effectivePrevId = overridePrevId ?? resolvedPreviousId;
    const resolvedRoomId = roomId ?? localEntry?.payload.roomId ?? activeRoomId ?? 1;
    const reporterName = ownerName ?? undefined;

    if (isOffline) {
      const payload: OpsOutboxPayload = {
        roomId: resolvedRoomId,
        messageId: message.id,
        targetRoomName,
        ...(cleanNote ? { note: cleanNote } : {}),
        includeContext: false,
        digestVersion,
        previewDigest,
        excerptDigest,
        clientReportId,
        clientReportedAt,
        ...(effectivePrevId != null ? { previousReportId: effectivePrevId } : {}),
        ...(reporterName ? { reporterName } : {}),
        ...(telemetry ? { telemetry } : {}),
      };
      if (localEntry) onUpdateAndResendOffline?.(message.id, payload);
      else onEnqueueOffline?.(payload);
      onClose();
      return;
    }

    const override = createReportRef.current;
    const currentHttp = httpRef.current;
    if ((!override && !currentHttp) || connectionMode === "preview") {
      setError("Connect to a server to send incident reports.");
      return;
    }
    if (!preview) {
      setError("Load the report details first, then try again.");
      return;
    }

    setSubmitting(true);
    setError(null);
    setSendFailed(false);
    setMismatchReason(null);
    try {
      const requestPayload: CreateOpsReportRequest = {
        messageId: message.id,
        ...(cleanNote ? { note: cleanNote } : {}),
        includeContext: effectiveIncludeContext,
        digestVersion: listVersion,
        previewDigest,
        excerptDigest,
        clientReportId,
        clientReportedAt,
        ...(effectivePrevId != null ? { previousReportId: effectivePrevId } : {}),
        ...(reporterName ? { reporterName } : {}),
        ...(telemetry ? { telemetry } : {}),
      };
      const res = override ? await override(requestPayload) : await createOpsExtensionClient(currentHttp!).createReport(requestPayload);
      onReportSent?.(resolvedRoomId, message.id, res);
      if (localEntry) {
        onDiscardOffline?.(message.id);
      }
      if (res.alreadyReported && !attemptedSendRef.current) {
        uiRef.current?.notify({
          title: "Already reported",
          body: `Opened in #${res.targetRoomName}`,
          tone: "neutral",
        });
        onClose();
        onJumpToMessage?.(res.targetRoomId, res.reportMessageId).catch(() => undefined);
        return;
      }
      uiRef.current?.notify({
        title: `Reported to #${res.targetRoomName}`,
        tone: "success",
      });
      onClose();
    } catch (err) {
      const info = extractOpsErrorInfo(err);
      if (info.status === 409 && (info.code === "preview_mismatch" || info.code === "version_mismatch")) {
        const mismatch = info.mismatch;
        const reason: OpsReviewReason = mismatch?.reason ?? (info.code === "version_mismatch" ? "version_mismatch" : "message_changed");
        if (mismatch?.preview) setPreview(mismatch.preview);
        else await loadPreview(message.id);
        if (
          mismatch &&
          "note" in mismatch &&
          (reason === "note_redacted" || (typeof mismatch.note === "string" && mismatch.note !== cleanNote))
        ) {
          setNote(digest.clipUnicodeChars(mismatch.note ?? "", noteMaxChars));
        }
        setSendFailed(false);
        setMismatchReason(reason);
      } else if (info.status === 404) {
        setIsDeleted(true);
        setSendFailed(false);
        setMismatchReason("message_deleted");
      } else {
        attemptedSendRef.current = true;
        setSendFailed(true);
        setError(info.message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const addedWhenSendsCopy =
    authorKind === "agent"
      ? "Added when it sends: model, what it runs on, run, session, computer, number of steps and linked task. Keys and passwords are hidden."
      : "Added when it sends: linked task. Keys and passwords are hidden.";
  const offlineHintCopy = serverUnreachable
    ? "Can't reach your server. It sends when it's back."
    : "You're offline. It sends when you're back.";
  const isSavedOrFailed = Boolean(localEntry) || sendFailed;
  const mismatchParts = mismatchReason ? opsMismatchParts(mismatchReason) : null;
  const messageTime = formatOpsTime(preview?.source.messageAt ?? message.at);
  const isMac = typeof navigator !== "undefined" && /mac/i.test(navigator.platform || navigator.userAgent || "");
  const sendShortcutLabel = isMac ? "⌘↵" : "Ctrl↵";
  const sendDisabled = loading || (!isOffline && (!preview || connectionMode === "preview"));
  const primaryLabel = submitting ? "Sending…" : sendFailed ? "Try again" : sendCtaLabel;

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 50,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: OPS_DESKTOP_TOKENS.spaceLg,
        background: OPS_DESKTOP_TOKENS.scrim,
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget && !submitting) {
          onClose();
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
          maxWidth: 520,
          maxHeight: "calc(100vh - 32px)",
          overflowY: "auto",
          borderRadius: OPS_DESKTOP_TOKENS.radiusLg,
          border: `1px solid ${OPS_DESKTOP_TOKENS.border}`,
          background: OPS_DESKTOP_TOKENS.cardBg,
          color: OPS_DESKTOP_TOKENS.text,
          padding: OPS_DESKTOP_TOKENS.spaceLg,
          boxShadow: "0 20px 48px rgba(0, 0, 0, 0.24)",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "space-between",
            gap: OPS_DESKTOP_TOKENS.spaceMd,
            marginBottom: OPS_DESKTOP_TOKENS.spaceMd,
          }}
        >
          <div style={{ minWidth: 0 }}>
            <h2
              id={titleId}
              style={{
                margin: 0,
                display: "inline-flex",
                alignItems: "center",
                gap: OPS_DESKTOP_TOKENS.spaceSm,
                fontSize: OPS_DESKTOP_TOKENS.fontTitle,
                fontWeight: 600,
                color: OPS_DESKTOP_TOKENS.text,
              }}
            >
              <OpsIcon name="bug" size={16} style={{ color: OPS_DESKTOP_TOKENS.text }} />
              <span>Report to Ops</span>
            </h2>
            <p
              id={descId}
              style={{
                margin: `${OPS_DESKTOP_TOKENS.spaceXs} 0 0`,
                fontSize: OPS_DESKTOP_TOKENS.fontCaption,
                lineHeight: OPS_DESKTOP_TOKENS.lineCaption,
                color: OPS_DESKTOP_TOKENS.textMuted,
              }}
            >
              {isOffline ? `${targetLabel} gets your name and this` : `${targetLabel} gets your name and only this`}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close"
            disabled={submitting}
            onClick={onClose}
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              width: 28,
              height: 28,
              borderRadius: OPS_DESKTOP_TOKENS.radiusSm,
              border: "none",
              background: "transparent",
              color: OPS_DESKTOP_TOKENS.textMuted,
              cursor: submitting ? "not-allowed" : "pointer",
            }}
          >
            <OpsIcon name="x" size={16} />
          </button>
        </div>

        <div
          data-testid="report-to-ops-dialog"
          style={{ display: "flex", flexDirection: "column", gap: OPS_DESKTOP_TOKENS.spaceMd }}
          onKeyDown={(event) => {
            if (
              event.key === "Enter" &&
              (event.metaKey || event.ctrlKey) &&
              !sendDisabled &&
              !submitting &&
              !isDeleted &&
              !isActiveExisting
            ) {
              event.preventDefault();
              handleSubmit().catch(() => undefined);
            }
          }}
        >
          {mismatchParts && (
            <div
              role="alert"
              data-testid="ops-mismatch-banner"
              style={{
                display: "flex",
                alignItems: "flex-start",
                gap: OPS_DESKTOP_TOKENS.spaceSm,
                borderRadius: OPS_DESKTOP_TOKENS.radiusMd,
                border: `1px solid ${isDeleted ? OPS_DESKTOP_TOKENS.danger : OPS_DESKTOP_TOKENS.warn}`,
                background: isDeleted ? OPS_DESKTOP_TOKENS.dangerSoft : OPS_DESKTOP_TOKENS.warnSoft,
                color: isDeleted ? OPS_DESKTOP_TOKENS.dangerText : OPS_DESKTOP_TOKENS.textMuted,
                padding: `${OPS_DESKTOP_TOKENS.spaceSm} ${OPS_DESKTOP_TOKENS.spaceMd}`,
                fontSize: OPS_DESKTOP_TOKENS.fontCaption,
                lineHeight: OPS_DESKTOP_TOKENS.lineCaption,
              }}
            >
              <OpsIcon
                name="eye"
                size={16}
                style={{ marginTop: 2, color: isDeleted ? OPS_DESKTOP_TOKENS.dangerText : OPS_DESKTOP_TOKENS.text }}
              />
              <span style={{ minWidth: 0 }}>
                <strong style={{ fontWeight: 600, color: isDeleted ? OPS_DESKTOP_TOKENS.dangerText : OPS_DESKTOP_TOKENS.text }}>
                  {mismatchParts.title}
                </strong>
                {mismatchParts.body ? ` ${mismatchParts.body}` : ""}
              </span>
            </div>
          )}

          {existing && !isDeleted && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: OPS_DESKTOP_TOKENS.spaceSm,
                borderRadius: OPS_DESKTOP_TOKENS.radiusMd,
                border: `1px solid ${OPS_DESKTOP_TOKENS.borderSubtle}`,
                background: OPS_DESKTOP_TOKENS.surfaceRaised,
                padding: `${OPS_DESKTOP_TOKENS.spaceSm} ${OPS_DESKTOP_TOKENS.spaceMd}`,
                fontSize: OPS_DESKTOP_TOKENS.fontCaption,
              }}
            >
              <span
                style={{
                  borderRadius: OPS_DESKTOP_TOKENS.radiusPill,
                  padding: "2px 8px",
                  fontSize: OPS_DESKTOP_TOKENS.fontMicro,
                  fontWeight: 600,
                  background: existing.status === "resolved" ? OPS_DESKTOP_TOKENS.successSoft : OPS_DESKTOP_TOKENS.warnSoft,
                  color: existing.status === "resolved" ? OPS_DESKTOP_TOKENS.successText : OPS_DESKTOP_TOKENS.warnText,
                }}
              >
                {opsStatusLabel(existing.status)}
              </span>
              <span style={{ color: OPS_DESKTOP_TOKENS.textMuted }}>
                {existing.status === "resolved"
                  ? `Previous report resolved${existing.resolution ? ` — ${existing.resolution}` : ""}.`
                  : `Already reported in ${targetLabel}${existing.resolution ? ` — ${existing.resolution}` : ""}.`}
              </span>
            </div>
          )}

          {!isDeleted && (
            <>
              <div
                style={{
                  overflow: "hidden",
                  borderRadius: OPS_DESKTOP_TOKENS.radiusMd,
                  border: `1px solid ${messageChanged ? OPS_DESKTOP_TOKENS.warn : OPS_DESKTOP_TOKENS.borderSubtle}`,
                  background: OPS_DESKTOP_TOKENS.cardBg,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 6,
                    background: OPS_DESKTOP_TOKENS.surfaceRaised,
                    padding: "10px 12px",
                  }}
                >
                  {!isOffline && includeContext && contextItems.length > 0 && (
                    <div
                      data-testid="ops-inline-context"
                      style={{
                        marginBottom: 4,
                        display: "flex",
                        flexDirection: "column",
                        gap: 4,
                        fontSize: OPS_DESKTOP_TOKENS.fontMicro,
                        color: OPS_DESKTOP_TOKENS.textMuted,
                      }}
                    >
                      {contextItems.map((item) => (
                        <div key={item.messageId}>
                          <span style={{ fontWeight: 600, color: OPS_DESKTOP_TOKENS.text }}>{item.authorLabel}</span> {item.excerpt}
                        </div>
                      ))}
                    </div>
                  )}
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: OPS_DESKTOP_TOKENS.spaceSm,
                      fontSize: OPS_DESKTOP_TOKENS.fontMicro,
                      fontWeight: 500,
                      color: OPS_DESKTOP_TOKENS.textFaint,
                    }}
                  >
                    <span style={{ minWidth: 0, flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {loading
                        ? "Loading message…"
                        : preview
                          ? `${preview.source.authorLabel}${messageTime ? ` · ${messageTime}` : ""}`
                          : roomName
                            ? `#${roomName}${messageTime ? ` · ${messageTime}` : ""}`
                            : messageTime || "Message"}
                    </span>
                    {messageChanged && (
                      <span
                        data-testid="ops-message-changed-badge"
                        style={{
                          borderRadius: OPS_DESKTOP_TOKENS.radiusPill,
                          padding: "1px 8px",
                          background: OPS_DESKTOP_TOKENS.warnSoft,
                          color: OPS_DESKTOP_TOKENS.warnText,
                          fontSize: OPS_DESKTOP_TOKENS.fontMicro,
                          fontWeight: 600,
                        }}
                      >
                        Changed
                      </span>
                    )}
                  </div>
                  <div
                    data-testid="ops-preview-excerpt"
                    style={{
                      maxHeight: 144,
                      overflowY: "auto",
                      whiteSpace: "pre-wrap",
                      fontSize: OPS_DESKTOP_TOKENS.fontCaption,
                      lineHeight: OPS_DESKTOP_TOKENS.lineCaption,
                      color: OPS_DESKTOP_TOKENS.text,
                    }}
                  >
                    {excerpt}
                  </div>
                </div>

                {!isActiveExisting && (
                  <>
                    <div style={{ display: "flex", flexDirection: "column", gap: OPS_DESKTOP_TOKENS.spaceSm, padding: "10px 12px" }}>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                        {chips.map((chip) => {
                          const expanded = expandedChipId === chip.id;
                          const showDot = detailsChanged && (chip.id === "model" || chip.id === "run" || chip.id === "task");
                          const isNetwork = chip.id === "network";
                          return (
                            <button
                              key={chip.id}
                              type="button"
                              data-testid={`ops-detail-chip-${chip.id}`}
                              aria-expanded={expanded}
                              onClick={() => setExpandedChipId((cur) => (cur === chip.id ? null : chip.id))}
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 6,
                                borderRadius: OPS_DESKTOP_TOKENS.radiusPill,
                                border: `1px solid ${expanded ? OPS_DESKTOP_TOKENS.accent : showDot ? OPS_DESKTOP_TOKENS.warn : OPS_DESKTOP_TOKENS.borderSubtle}`,
                                background: OPS_DESKTOP_TOKENS.surfaceRaised,
                                color: expanded || showDot ? OPS_DESKTOP_TOKENS.text : OPS_DESKTOP_TOKENS.textMuted,
                                padding: "4px 10px",
                                fontSize: OPS_DESKTOP_TOKENS.fontMicro,
                                fontWeight: 500,
                                cursor: "pointer",
                              }}
                            >
                              {showDot ? (
                                <span
                                  aria-hidden="true"
                                  style={{
                                    width: 6,
                                    height: 6,
                                    borderRadius: OPS_DESKTOP_TOKENS.radiusPill,
                                    background: OPS_DESKTOP_TOKENS.warn,
                                  }}
                                />
                              ) : isNetwork ? (
                                <span
                                  aria-hidden="true"
                                  style={{
                                    width: 6,
                                    height: 6,
                                    borderRadius: OPS_DESKTOP_TOKENS.radiusPill,
                                    background:
                                      isOffline || chip.label === "Offline" ? OPS_DESKTOP_TOKENS.textFaint : OPS_DESKTOP_TOKENS.success,
                                  }}
                                />
                              ) : null}
                              <span>{chip.label}</span>
                            </button>
                          );
                        })}
                      </div>
                      {expandedChip && (
                        <dl
                          data-testid={`ops-detail-panel-${expandedChip.id}`}
                          style={{
                            margin: 0,
                            display: "flex",
                            flexDirection: "column",
                            gap: 4,
                            borderRadius: OPS_DESKTOP_TOKENS.radiusMd,
                            border: `1px solid ${OPS_DESKTOP_TOKENS.borderSubtle}`,
                            background: OPS_DESKTOP_TOKENS.bg,
                            padding: `${OPS_DESKTOP_TOKENS.spaceSm} ${OPS_DESKTOP_TOKENS.spaceMd}`,
                            fontSize: OPS_DESKTOP_TOKENS.fontCaption,
                            color: OPS_DESKTOP_TOKENS.textMuted,
                          }}
                        >
                          {expandedChip.rows.map((row) => (
                            <div key={row.label} style={{ display: "flex", alignItems: "baseline", gap: OPS_DESKTOP_TOKENS.spaceSm }}>
                              <dt style={{ width: 96, flexShrink: 0, color: OPS_DESKTOP_TOKENS.textFaint }}>{row.label}</dt>
                              <dd style={{ margin: 0, minWidth: 0, wordBreak: "break-word", color: OPS_DESKTOP_TOKENS.text }}>
                                {row.value}
                              </dd>
                            </div>
                          ))}
                        </dl>
                      )}
                      {isOffline && (
                        <div style={{ fontSize: OPS_DESKTOP_TOKENS.fontMicro, color: OPS_DESKTOP_TOKENS.textFaint }}>
                          {addedWhenSendsCopy}
                        </div>
                      )}
                    </div>

                    {!isOffline && contextItems.length > 0 && (
                      <div style={{ borderTop: `1px solid ${OPS_DESKTOP_TOKENS.borderSubtle}`, padding: "8px 12px" }}>
                        <label
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: OPS_DESKTOP_TOKENS.spaceSm,
                            fontSize: OPS_DESKTOP_TOKENS.fontCaption,
                            color: OPS_DESKTOP_TOKENS.text,
                            cursor: "pointer",
                          }}
                        >
                          <input
                            type="checkbox"
                            data-testid="ops-include-context"
                            checked={includeContext}
                            onChange={(event) => setIncludeContext(event.target.checked)}
                          />
                          <span>{`Include nearby messages (${contextItems.length})`}</span>
                        </label>
                      </div>
                    )}
                  </>
                )}
              </div>

              {!isActiveExisting && (
                <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      fontSize: OPS_DESKTOP_TOKENS.fontMicro,
                      color: OPS_DESKTOP_TOKENS.textMuted,
                    }}
                  >
                    <label htmlFor="ops-note-input">Add a note (optional)</label>
                    <span style={{ fontVariantNumeric: "tabular-nums", color: OPS_DESKTOP_TOKENS.textFaint }}>
                      {noteChars}/{noteMaxChars}
                    </span>
                  </div>
                  <textarea
                    id="ops-note-input"
                    data-testid="ops-note-input"
                    rows={2}
                    value={note}
                    placeholder="What went wrong?"
                    onChange={(event) => setNote(digest.clipUnicodeChars(event.target.value, noteMaxChars))}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && !event.shiftKey) {
                        event.preventDefault();
                        if (!sendDisabled && !submitting) {
                          handleSubmit().catch(() => undefined);
                        }
                      }
                    }}
                    style={{
                      width: "100%",
                      boxSizing: "border-box",
                      borderRadius: OPS_DESKTOP_TOKENS.radiusMd,
                      border: `1px solid ${OPS_DESKTOP_TOKENS.border}`,
                      background: OPS_DESKTOP_TOKENS.bg,
                      color: OPS_DESKTOP_TOKENS.text,
                      padding: `${OPS_DESKTOP_TOKENS.spaceSm} ${OPS_DESKTOP_TOKENS.spaceMd}`,
                      fontSize: OPS_DESKTOP_TOKENS.fontBody,
                      lineHeight: OPS_DESKTOP_TOKENS.lineBody,
                      resize: "vertical",
                    }}
                  />
                </div>
              )}

              {isOffline && (
                <div
                  data-testid="ops-offline-hint"
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 6,
                    fontSize: OPS_DESKTOP_TOKENS.fontCaption,
                    color: OPS_DESKTOP_TOKENS.textMuted,
                  }}
                >
                  <OpsIcon name="cloud-off" size={14} />
                  <span>{offlineHintCopy}</span>
                </div>
              )}
            </>
          )}

          {error && (
            <div
              role="alert"
              data-testid="ops-report-error"
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                borderRadius: OPS_DESKTOP_TOKENS.radiusMd,
                background: OPS_DESKTOP_TOKENS.dangerSoft,
                color: OPS_DESKTOP_TOKENS.dangerText,
                padding: `${OPS_DESKTOP_TOKENS.spaceSm} ${OPS_DESKTOP_TOKENS.spaceMd}`,
                fontSize: OPS_DESKTOP_TOKENS.fontCaption,
              }}
            >
              {sendFailed && <OpsIcon name="rotate-ccw" size={14} />}
              <span>{sendFailed ? "Didn't send. Your note is kept." : error}</span>
            </div>
          )}

          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "flex-end",
              gap: OPS_DESKTOP_TOKENS.spaceSm,
              marginTop: OPS_DESKTOP_TOKENS.spaceXs,
            }}
          >
            {isDeleted ? (
              <button type="button" data-testid="ops-discard-report" style={dialogButtonStyle("danger", false)} onClick={handleDiscard}>
                Discard report
              </button>
            ) : (
              <>
                {isSavedOrFailed && !isActiveExisting && (
                  <button
                    type="button"
                    data-testid="ops-discard-report"
                    disabled={submitting}
                    style={{ ...dialogButtonStyle("ghost", submitting), marginRight: "auto" }}
                    onClick={handleDiscard}
                  >
                    Discard report
                  </button>
                )}
                <button type="button" disabled={submitting} style={dialogButtonStyle("ghost", submitting)} onClick={onClose}>
                  {isSavedOrFailed ? "Close" : "Cancel"}
                </button>
                {isActiveExisting ? (
                  <button
                    type="button"
                    data-testid="ops-open-existing"
                    disabled={submitting}
                    style={dialogButtonStyle("secondary", submitting)}
                    onClick={openExisting}
                  >
                    Open in {targetLabel}
                  </button>
                ) : (
                  <>
                    {!isOffline && !loading && !preview && connectionMode !== "preview" && (
                      <button
                        type="button"
                        data-testid="ops-retry-preview"
                        style={dialogButtonStyle("secondary", false)}
                        onClick={() => {
                          loadPreview(message.id).catch(() => undefined);
                        }}
                      >
                        Try again
                      </button>
                    )}
                    <button
                      ref={sendBtnRef}
                      type="button"
                      data-testid="ops-report-submit"
                      disabled={submitting || sendDisabled}
                      style={dialogButtonStyle("primary", submitting || sendDisabled)}
                      onClick={() => {
                        handleSubmit().catch(() => undefined);
                      }}
                    >
                      <span>{primaryLabel}</span>
                      {!submitting && !sendFailed && (
                        <kbd style={{ marginLeft: 4, fontSize: OPS_DESKTOP_TOKENS.fontMicro, opacity: 0.7 }}>{sendShortcutLabel}</kbd>
                      )}
                    </button>
                  </>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
