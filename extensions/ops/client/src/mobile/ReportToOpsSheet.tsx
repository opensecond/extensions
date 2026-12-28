import type {
  ChatMsg,
  CreateOpsReportRequest,
  CreateOpsReportResponse,
  OpsClientTelemetry,
  OpsReportPreviewResponse,
} from "@opensecond/api-types";
import type { HostHttpClient, HostUiBridge } from "@opensecond/client-kernel";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createOpsExtensionClient } from "../api.js";
import {
  OPS_REPORT_DIGEST_VERSION,
  OPS_REPORT_NOTE_MAX_CHARS,
  buildOpsDetailChips,
  createClientReportId,
  extractOpsErrorInfo,
  formatOpsTime,
  opsMismatchBanner,
  opsMismatchParts,
  opsStatusLabel,
  truncateOpsTarget,
  type OpsDigestBridge,
  type OpsOutboxEntry,
  type OpsOutboxPayload,
  type OpsReviewReason,
} from "../model.js";
import type { OpsMobileUiKit } from "./types.js";

export interface ReportToOpsSheetProps {
  message: ChatMsg | null;
  roomId: number;
  roomName?: string;
  spaceName?: string;
  localEntry?: OpsOutboxEntry | null;
  previousReportId?: number | null;
  noInternet: boolean;
  serverUnreachable: boolean;
  onFallback: boolean;
  http?: HostHttpClient | null;
  ui: OpsMobileUiKit;
  hostUi?: Pick<HostUiBridge, "notify">;
  digest: OpsDigestBridge;
  telemetry?: OpsClientTelemetry | null;
  collectTelemetry?: (opts: { noInternet: boolean; serverUnreachable: boolean; onFallback: boolean }) => OpsClientTelemetry;
  previewReport?: (messageId: number) => Promise<OpsReportPreviewResponse>;
  createReport?: (request: CreateOpsReportRequest) => Promise<CreateOpsReportResponse>;
  onHoldOpsReport?: (clientId: string, held: boolean) => void;
  onEnqueueOpsReport?: (payload: OpsOutboxPayload) => void;
  onUpdateAndResendOpsReport?: (clientId: string, payload: OpsOutboxPayload) => void;
  onDiscardOpsReport?: (clientId: string) => void;
  onRecordOpsReportSent?: (roomId: number, messageId: number, response: CreateOpsReportResponse) => void;
  onClose: () => void;
  onJumpToRoomMessage: (roomId: number, messageId: number) => void;
  onAlreadyReported?: (targetRoomId: number, reportMessageId: number) => void;
}

function defaultMobileTelemetry(opts: { noInternet: boolean; serverUnreachable: boolean; onFallback: boolean }): OpsClientTelemetry {
  return {
    networkState: opts.noInternet ? "no_internet" : opts.serverUnreachable ? "offline" : "online",
    transport: opts.onFallback ? "fallback" : "direct",
  };
}

/** Platform-neutral Mobile confirmation sheet for reporting a message to `#ops`. */
export function ReportToOpsSheet(props: ReportToOpsSheetProps) {
  if (props.message === null) return null;
  const key = `${props.message.id}:${props.localEntry?.clientId ?? "new"}:${props.previousReportId ?? 0}`;
  return <ReportToOpsSheetBody key={key} {...props} message={props.message} />;
}

function ReportToOpsSheetBody({
  message,
  roomId,
  roomName,
  spaceName,
  localEntry,
  previousReportId,
  noInternet,
  serverUnreachable,
  onFallback,
  http = null,
  ui,
  digest,
  telemetry: injectedTelemetry = null,
  collectTelemetry,
  previewReport,
  createReport,
  onHoldOpsReport,
  onEnqueueOpsReport,
  onUpdateAndResendOpsReport,
  onDiscardOpsReport,
  onRecordOpsReportSent,
  onClose,
  onJumpToRoomMessage,
  onAlreadyReported,
}: Omit<ReportToOpsSheetProps, "message"> & { message: ChatMsg }) {
  const { Button, Icon, Pressable, ScrollView, Sheet, Switch, Text, TextInput, View, theme } = ui;
  const { colors, radius, spacing } = theme;
  const hairline = ui.hairlineWidth ?? 1;
  const isOffline = noInternet || serverUnreachable;
  const noteMaxChars = digest.noteMaxChars ?? OPS_REPORT_NOTE_MAX_CHARS;
  const digestVersion = digest.digestVersion ?? OPS_REPORT_DIGEST_VERSION;
  const initialReviewPreview =
    localEntry?.payload.reviewPayload && typeof localEntry.payload.reviewPayload === "object"
      ? ((localEntry.payload.reviewPayload as { preview?: OpsReportPreviewResponse }).preview ?? null)
      : null;

  const [preview, setPreview] = useState<OpsReportPreviewResponse | null>(initialReviewPreview);
  const [loading, setLoading] = useState(!isOffline && !initialReviewPreview && localEntry?.payload.reviewReason !== "message_deleted");
  const [note, setNote] = useState(() => digest.clipUnicodeChars(localEntry?.payload.note ?? "", noteMaxChars));
  const [includeContext, setIncludeContext] = useState(() => (!isOffline ? Boolean(localEntry?.payload.includeContext) : false));
  const [expandedChipId, setExpandedChipId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sendFailed, setSendFailed] = useState(false);
  const [mismatchReason, setMismatchReason] = useState<OpsReviewReason | null>(localEntry?.payload.reviewReason ?? null);
  const [isDeleted, setIsDeleted] = useState(localEntry?.payload.reviewReason === "message_deleted");
  const [error, setError] = useState<string | null>(null);
  const [clientReportId] = useState(() => localEntry?.payload.clientReportId ?? createClientReportId());
  const [clientReportedAt] = useState(() => localEntry?.payload.clientReportedAt ?? new Date().toISOString());
  const telemetry = useMemo<OpsClientTelemetry>(() => {
    if (localEntry?.payload.telemetry) return localEntry.payload.telemetry;
    if (injectedTelemetry) return injectedTelemetry;
    const collect = collectTelemetry ?? defaultMobileTelemetry;
    return collect({ noInternet, serverUnreachable, onFallback });
  }, [collectTelemetry, injectedTelemetry, localEntry?.payload.telemetry, noInternet, onFallback, serverUnreachable]);

  const prevOfflineRef = useRef(isOffline);
  const attemptedSendRef = useRef(localEntry?.status === "failed");
  const heldClientId = localEntry?.clientId ?? null;
  const httpRef = useRef(http);
  httpRef.current = http;
  const previewReportRef = useRef(previewReport);
  previewReportRef.current = previewReport;
  const createReportRef = useRef(createReport);
  createReportRef.current = createReport;
  const onHoldRef = useRef(onHoldOpsReport);
  onHoldRef.current = onHoldOpsReport;
  const announceRef = useRef(ui.announce);
  announceRef.current = ui.announce;

  useEffect(() => {
    if (!heldClientId) return;
    onHoldRef.current?.(heldClientId, true);
    return () => {
      onHoldRef.current?.(heldClientId, false);
    };
  }, [heldClientId]);

  const announce = useCallback((text: string) => {
    try {
      announceRef.current?.(text);
    } catch {
      // Ignore outside native accessibility runtimes.
    }
  }, []);

  const loadPreview = useCallback(async () => {
    const override = previewReportRef.current;
    const currentHttp = httpRef.current;
    if (!override && !currentHttp) {
      setPreview(null);
      setLoading(false);
      setError("Could not load report details. Try again.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const next = override ? await override(message.id) : await createOpsExtensionClient(currentHttp!).previewReport(message.id);
      setPreview(next);
      setIsDeleted(false);
    } catch (err) {
      setPreview(null);
      const info = extractOpsErrorInfo(err);
      if (info.status === 404) {
        setIsDeleted(true);
        setMismatchReason("message_deleted");
        announce(opsMismatchBanner("message_deleted"));
      } else {
        const msg = info.message || "Could not load report details. Try again.";
        setError(msg);
        announce(msg);
      }
    } finally {
      setLoading(false);
    }
  }, [announce, message.id]);

  useEffect(() => {
    if (isOffline || isDeleted || initialReviewPreview) return;
    const override = previewReportRef.current;
    const currentHttp = httpRef.current;
    if (!override && !currentHttp) {
      setLoading(false);
      return;
    }
    let active = true;
    const request = override ? override(message.id) : createOpsExtensionClient(currentHttp!).previewReport(message.id);
    request
      .then((next) => {
        if (active) {
          setPreview(next);
          setIsDeleted(false);
        }
      })
      .catch((err: unknown) => {
        if (!active) return;
        setPreview(null);
        const info = extractOpsErrorInfo(err);
        if (info.status === 404) {
          setIsDeleted(true);
          setMismatchReason("message_deleted");
          announce(opsMismatchBanner("message_deleted"));
        } else {
          const msg = info.message || "Could not load report details. Try again.";
          setError(msg);
          announce(msg);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [announce, initialReviewPreview, isDeleted, isOffline, message.id]);

  useEffect(() => {
    const wasOffline = prevOfflineRef.current;
    prevOfflineRef.current = isOffline;
    if (!wasOffline || isOffline || isDeleted) return;
    const override = previewReportRef.current;
    const currentHttp = httpRef.current;
    if (!override && !currentHttp) return;
    let active = true;
    setLoading(true);
    setError(null);
    const request = override ? override(message.id) : createOpsExtensionClient(currentHttp!).previewReport(message.id);
    request
      .then((next) => {
        if (active) {
          setPreview(next);
          setError(null);
          setIsDeleted(false);
        }
      })
      .catch((err: unknown) => {
        if (!active) return;
        setPreview(null);
        const info = extractOpsErrorInfo(err);
        if (info.status === 404) {
          setIsDeleted(true);
          setMismatchReason("message_deleted");
          announce(opsMismatchBanner("message_deleted"));
        } else {
          const msg = info.message || "Could not load report details. Try again.";
          setError(msg);
          announce(msg);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [announce, isDeleted, isOffline, message.id]);

  const existing = preview?.existingReport ?? null;
  const resolvedPreviousId =
    previousReportId ?? localEntry?.payload.previousReportId ?? (existing?.status === "resolved" ? existing.reportId : undefined);
  const isActiveExisting = existing !== null && existing.status !== "resolved" && !localEntry;
  const targetRoomName = preview?.targetRoomName ?? localEntry?.payload.targetRoomName ?? "ops";
  const targetLabel = `#${targetRoomName}`;
  const sendCtaLabel = `Send to #${truncateOpsTarget(targetRoomName, 22)}`;
  const contextItems = !isOffline ? (preview?.context ?? []) : [];
  const authorKind = preview ? digest.opsDigestAuthorKindFromSource(preview.source.authorKind) : message.mine ? "human" : "agent";
  const excerptText = preview?.source.excerpt ?? message.text;
  const messageChanged = mismatchReason === "message_changed" || mismatchReason === "message_redacted";
  const detailsChanged = mismatchReason === "details_changed" || mismatchReason === "version_mismatch";
  const noteChars = Array.from(note).length;

  const chips = useMemo(
    () =>
      buildOpsDetailChips({
        source: preview?.source ?? null,
        roomName,
        spaceName,
        messageId: message.id,
        messageAt: message.at,
        runtime: isOffline ? null : (preview?.runtime ?? null),
        linked: isOffline ? null : (preview?.linked ?? null),
        telemetry,
      }),
    [isOffline, message.at, message.id, preview, roomName, spaceName, telemetry],
  );
  const expandedChip = chips.find((chip) => chip.id === expandedChipId) ?? null;

  const handleDiscard = () => {
    if (localEntry) {
      onDiscardOpsReport?.(localEntry.clientId);
    }
    announce("Report discarded");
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
      messageExcerpt: excerptText,
      note: cleanNote || null,
      includeContext: effectiveIncludeContext,
      context: digestCtx,
    });
    const excerptDigest = digest.computeOpsExcerptDigest(excerptText);
    const effectivePrevId = overridePrevId ?? resolvedPreviousId;

    if (isOffline) {
      const payload: OpsOutboxPayload = {
        roomId,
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
        telemetry,
      };
      if (localEntry) onUpdateAndResendOpsReport?.(localEntry.clientId, payload);
      else onEnqueueOpsReport?.(payload);
      onClose();
      return;
    }

    const override = createReportRef.current;
    const currentHttp = httpRef.current;
    if ((!override && !currentHttp) || !preview) {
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
        telemetry,
      };
      const res = override ? await override(requestPayload) : await createOpsExtensionClient(currentHttp!).createReport(requestPayload);
      onRecordOpsReportSent?.(roomId, message.id, res);
      if (localEntry) {
        onDiscardOpsReport?.(localEntry.clientId);
      }
      onClose();
      if (res.alreadyReported && !attemptedSendRef.current) {
        if (onAlreadyReported) onAlreadyReported(res.targetRoomId, res.reportMessageId);
        else onJumpToRoomMessage(res.targetRoomId, res.reportMessageId);
      }
    } catch (err) {
      const info = extractOpsErrorInfo(err);
      if (info.status === 409 && (info.code === "preview_mismatch" || info.code === "version_mismatch")) {
        const mismatch = info.mismatch;
        const reason: OpsReviewReason = mismatch?.reason ?? (info.code === "version_mismatch" ? "version_mismatch" : "message_changed");
        if (mismatch?.preview) setPreview(mismatch.preview);
        else await loadPreview();
        if (
          mismatch &&
          "note" in mismatch &&
          (reason === "note_redacted" || (typeof mismatch.note === "string" && mismatch.note !== cleanNote))
        ) {
          setNote(digest.clipUnicodeChars(mismatch.note ?? "", noteMaxChars));
        }
        setSendFailed(false);
        setMismatchReason(reason);
        announce(opsMismatchBanner(reason));
      } else if (info.status === 404) {
        setIsDeleted(true);
        setSendFailed(false);
        setMismatchReason("message_deleted");
        announce(opsMismatchBanner("message_deleted"));
      } else {
        attemptedSendRef.current = true;
        setSendFailed(true);
        setError(info.message);
        announce("Didn't send. Your note is kept.");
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
  const sendDisabled = loading || (!isOffline && !preview);
  const primaryLabel = submitting ? "Sending…" : sendFailed ? "Try again" : sendCtaLabel;

  return (
    <Sheet
      visible
      title="Report to Ops"
      onClose={submitting ? () => undefined : onClose}
      left={{ label: isSavedOrFailed ? "Close" : "Cancel", onPress: onClose, disabled: submitting }}
      footer={
        <View style={{ gap: spacing.xs }}>
          {isDeleted ? (
            <Button label="Discard report" variant="destructive" block onPress={handleDiscard} />
          ) : isActiveExisting ? (
            <Button
              label={`Open in ${targetLabel}`}
              variant="secondary"
              block
              disabled={submitting}
              onPress={() => {
                onClose();
                onJumpToRoomMessage(existing.targetRoomId, existing.reportMessageId);
              }}
            />
          ) : (
            <>
              {!isOffline && !loading && !preview ? (
                <Button
                  label="Try again"
                  variant="secondary"
                  block
                  onPress={() => {
                    loadPreview().catch(() => undefined);
                  }}
                />
              ) : null}
              <Button
                label={primaryLabel}
                block
                loading={submitting}
                disabled={sendDisabled}
                onPress={() => {
                  handleSubmit().catch(() => undefined);
                }}
              />
              {isSavedOrFailed ? (
                <Button label="Discard report" variant="plain" block disabled={submitting} onPress={handleDiscard} />
              ) : null}
            </>
          )}
        </View>
      }
    >
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 12, gap: spacing.md }}>
        {mismatchParts ? (
          <View
            testID="ops-mismatch-banner"
            accessibilityLiveRegion="polite"
            style={{
              flexDirection: "row",
              alignItems: "flex-start",
              gap: 8,
              borderWidth: hairline,
              borderColor: isDeleted ? colors.danger : colors.needsYou,
              backgroundColor: colors.surfaceRaised,
              borderRadius: radius.md,
              padding: spacing.sm,
            }}
          >
            <Icon name="eye-outline" size={16} color={isDeleted ? colors.danger : colors.text} />
            <Text variant="footnote" tone={isDeleted ? "danger" : "secondary"} style={{ flex: 1 }}>
              <Text variant="footnote" weight="600" tone={isDeleted ? "danger" : "primary"}>
                {mismatchParts.title}
              </Text>
              {mismatchParts.body ? ` ${mismatchParts.body}` : ""}
            </Text>
          </View>
        ) : (
          <Text variant="caption" tone="secondary">
            {isOffline ? `${targetLabel} gets your name and this` : `${targetLabel} gets your name and only this`}
          </Text>
        )}

        {existing && !isDeleted ? (
          <View
            style={{
              borderWidth: hairline,
              gap: 6,
              borderColor: colors.border,
              backgroundColor: colors.surfaceRaised,
              borderRadius: radius.md,
              padding: spacing.sm,
            }}
          >
            <Text variant="footnote">
              <Text variant="footnote" weight="600">
                {`${opsStatusLabel(existing.status)} · `}
              </Text>
              {existing.status === "resolved"
                ? `Previous report resolved${existing.resolution ? ` — ${existing.resolution}` : ""}.`
                : `Already reported in ${targetLabel}${existing.resolution ? ` — ${existing.resolution}` : ""}.`}
            </Text>
          </View>
        ) : null}

        {!isDeleted ? (
          <>
            <View
              style={{
                borderWidth: hairline,
                overflow: "hidden",
                borderColor: messageChanged ? colors.needsYou : colors.border,
                backgroundColor: colors.surface,
                borderRadius: radius.md,
              }}
            >
              <View style={{ gap: 6, backgroundColor: colors.surfaceRaised, padding: spacing.sm }}>
                {!isOffline && includeContext && contextItems.length > 0 ? (
                  <View testID="ops-inline-context" style={{ gap: 4, paddingBottom: 6 }}>
                    {contextItems.map((item) => (
                      <Text key={item.messageId} variant="caption" tone="secondary" numberOfLines={2}>
                        <Text variant="caption" weight="600">
                          {`${item.authorLabel} `}
                        </Text>
                        {item.excerpt}
                      </Text>
                    ))}
                  </View>
                ) : null}
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Text variant="caption" tone="tertiary" style={{ flex: 1 }} numberOfLines={1}>
                    {loading
                      ? "Loading message…"
                      : preview
                        ? `${preview.source.authorLabel}${messageTime ? ` · ${messageTime}` : ""}`
                        : roomName
                          ? `#${roomName}${messageTime ? ` · ${messageTime}` : ""}`
                          : messageTime || "Message"}
                  </Text>
                  {messageChanged ? (
                    <View
                      testID="ops-message-changed-badge"
                      style={{
                        borderRadius: 999,
                        borderWidth: hairline,
                        paddingHorizontal: 8,
                        paddingVertical: 1,
                        borderColor: colors.needsYou,
                        backgroundColor: colors.background,
                      }}
                    >
                      <Text variant="caption" weight="600" style={{ color: colors.needsYou }}>
                        Changed
                      </Text>
                    </View>
                  ) : null}
                </View>
                <Text testID="ops-preview-excerpt" variant="footnote" numberOfLines={3}>
                  {excerptText}
                </Text>
              </View>

              {!isActiveExisting ? (
                <>
                  <View style={{ paddingHorizontal: spacing.sm, paddingVertical: spacing.sm, gap: spacing.xs }}>
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                      {chips.map((chip) => {
                        const expanded = expandedChipId === chip.id;
                        const showDot = detailsChanged && (chip.id === "model" || chip.id === "run" || chip.id === "task");
                        const isNetwork = chip.id === "network";
                        return (
                          <Pressable
                            key={chip.id}
                            testID={`ops-detail-chip-${chip.id}`}
                            accessibilityRole="button"
                            accessibilityState={{ expanded }}
                            accessibilityLabel={`${chip.label}${showDot ? ", changed" : ""}`}
                            onPress={() => setExpandedChipId((cur) => (cur === chip.id ? null : chip.id))}
                            style={{
                              flexDirection: "row",
                              alignItems: "center",
                              gap: 6,
                              borderWidth: hairline,
                              paddingHorizontal: 12,
                              minHeight: 44,
                              maxWidth: "100%",
                              borderColor: expanded ? colors.accent : showDot ? colors.needsYou : colors.border,
                              backgroundColor: colors.surfaceRaised,
                              borderRadius: radius.pill ?? 999,
                            }}
                          >
                            {showDot ? (
                              <View style={{ width: 7, height: 7, borderRadius: 3.5, backgroundColor: colors.needsYou }} />
                            ) : isNetwork ? (
                              <View
                                style={{
                                  width: 7,
                                  height: 7,
                                  borderRadius: 3.5,
                                  backgroundColor: isOffline || chip.label === "Offline" ? colors.textTertiary : colors.done,
                                }}
                              />
                            ) : null}
                            <Text variant="caption" weight={expanded ? "600" : "400"} numberOfLines={1}>
                              {chip.label}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                    {expandedChip ? (
                      <View
                        testID={`ops-detail-panel-${expandedChip.id}`}
                        style={{
                          borderWidth: hairline,
                          gap: 6,
                          borderColor: colors.border,
                          backgroundColor: colors.background,
                          borderRadius: radius.md,
                          padding: spacing.sm,
                        }}
                      >
                        {expandedChip.rows.map((row) => (
                          <View key={row.label} style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
                            <Text variant="caption" tone="tertiary" style={{ width: 88 }}>
                              {row.label}
                            </Text>
                            <Text variant="caption" tone="secondary" style={{ flex: 1 }}>
                              {row.value}
                            </Text>
                          </View>
                        ))}
                      </View>
                    ) : null}
                    {isOffline ? (
                      <Text variant="caption" tone="tertiary">
                        {addedWhenSendsCopy}
                      </Text>
                    ) : null}
                  </View>

                  {!isOffline && contextItems.length > 0 ? (
                    <View style={{ borderTopWidth: hairline, borderTopColor: colors.border, paddingHorizontal: spacing.sm }}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44 }}>
                        <Text variant="footnote" style={{ flex: 1 }}>
                          {`Include nearby messages (${contextItems.length})`}
                        </Text>
                        <Switch
                          testID="ops-include-context"
                          accessibilityLabel="Include nearby messages"
                          accessibilityState={{ checked: !isOffline && includeContext }}
                          value={!isOffline && includeContext}
                          onValueChange={setIncludeContext}
                        />
                      </View>
                    </View>
                  ) : null}
                </>
              ) : null}
            </View>

            {!isActiveExisting ? (
              <View style={{ gap: spacing.xs }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Text variant="caption" tone="secondary" style={{ flex: 1 }}>
                    Add a note (optional)
                  </Text>
                  <Text variant="caption" tone="tertiary">
                    {`${noteChars}/${noteMaxChars}`}
                  </Text>
                </View>
                <TextInput
                  testID="ops-note-input"
                  accessibilityLabel="Add a note (optional)"
                  value={note}
                  multiline
                  onChangeText={(next) => setNote(digest.clipUnicodeChars(next, noteMaxChars))}
                  placeholder="What went wrong?"
                  placeholderTextColor={colors.textTertiary}
                  style={{
                    borderWidth: hairline,
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                    fontSize: 15,
                    minHeight: 72,
                    textAlignVertical: "top",
                    color: colors.text,
                    borderColor: colors.border,
                    backgroundColor: colors.background,
                    borderRadius: radius.md,
                  }}
                />
              </View>
            ) : null}

            {isOffline ? (
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 }}>
                <Icon name="cloud-offline-outline" size={15} color={colors.textSecondary} />
                <Text testID="ops-offline-hint" variant="caption" tone="secondary">
                  {offlineHintCopy}
                </Text>
              </View>
            ) : null}
          </>
        ) : null}

        {error ? (
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 }}>
            {sendFailed ? <Icon name="refresh-outline" size={15} color={colors.danger} /> : null}
            <Text testID="ops-report-error" accessibilityLiveRegion="assertive" variant="footnote" tone="danger" style={{ flex: 1 }}>
              {sendFailed ? "Didn't send. Your note is kept." : error}
            </Text>
          </View>
        ) : null}
      </ScrollView>
    </Sheet>
  );
}
