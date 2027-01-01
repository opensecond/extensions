import { useEffect, useState } from "react";
import type { ChatMsg, Issue, TaskStatus } from "@opensecond/api-types";
import { resolveTasksMobileTheme, useOptionalTasksMobileHost, type TasksMobileHostBridge, type TasksMobileUiKit } from "../host.js";
import { findLocalDuplicates } from "./issuesChannel.js";

/** Duplicate issue candidate shown inside [`TrackIssueSheet`]. */
export interface DuplicateCandidateView {
  readonly id: number;
  readonly key: string;
  readonly title: string;
  readonly status: TaskStatus;
}

/** Parameters passed when tracking a chat message in `# issues`. */
export interface TrackIssueSubmitParams {
  readonly messageId: number;
  readonly text: string;
  readonly spaceId: number | null;
  readonly channelId: number;
  readonly mergeIntoTaskId?: number;
  readonly forceNew?: boolean;
}

/** Props for [`TrackIssueSheet`]. */
export interface TrackIssueSheetProps {
  readonly message: ChatMsg | null;
  readonly spaceId: number | null;
  readonly roomId: number;
  readonly existingIssues?: readonly Issue[];
  readonly host?: TasksMobileHostBridge;
  readonly ui?: TasksMobileUiKit;
  readonly checkDuplicate?: (text: string, spaceId: number | null) => Promise<readonly DuplicateCandidateView[]>;
  readonly onTrack?: (params: TrackIssueSubmitParams) => Promise<void>;
  readonly onClose: () => void;
}

/**
 * Sheet opened when holding a chat message to track it in `# issues`.
 * Runs a duplicate check first (server endpoint with local stem-overlap fallback) so the owner can
 * choose "Same thing" (merge) or "It is new" instead of creating duplicate tickets.
 */
export function TrackIssueSheet({
  message,
  spaceId,
  roomId,
  existingIssues,
  host: hostOverride,
  ui: uiProp,
  checkDuplicate,
  onTrack,
  onClose,
}: TrackIssueSheetProps) {
  const host = useOptionalTasksMobileHost(hostOverride);
  const ui = uiProp ?? host?.ui;
  const resolvedIssues = existingIssues ?? host?.state?.issues;
  const [checking, setChecking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [duplicate, setDuplicate] = useState<DuplicateCandidateView | null>(null);
  const [prevMsgId, setPrevMsgId] = useState<number | null>(message?.id ?? null);
  const messageId = message?.id ?? null;

  if (messageId !== prevMsgId) {
    setPrevMsgId(messageId);
    setDuplicate(null);
    setChecking(messageId !== null);
    setBusy(false);
    setError(null);
  }

  useEffect(() => {
    if (!message) return undefined;
    let cancelled = false;
    const check = async (): Promise<readonly DuplicateCandidateView[]> => {
      if (checkDuplicate) {
        return checkDuplicate(message.text, spaceId);
      }
      if (host) {
        const res = await host.api.issues.checkDuplicate({ text: message.text, ...(spaceId != null ? { spaceId } : {}) });
        return (res.duplicates ?? []).map((m) => ({
          id: m.id,
          key: m.key,
          title: m.title,
          status: m.status,
        }));
      }
      return findLocalDuplicates(message.text, resolvedIssues, spaceId);
    };

    check()
      .then((matches) => {
        if (!cancelled) setDuplicate(matches[0] ?? null);
      })
      .catch(() => {
        if (!cancelled) {
          const fallback = findLocalDuplicates(message.text, resolvedIssues, spaceId)[0];
          setDuplicate(fallback ? { id: fallback.id, key: fallback.key, title: fallback.title, status: fallback.status } : null);
        }
      })
      .finally(() => {
        if (!cancelled) setChecking(false);
      });

    return () => {
      cancelled = true;
    };
  }, [message, spaceId, resolvedIssues, checkDuplicate, host]);

  if (!ui || !message) return null;
  const theme = resolveTasksMobileTheme(ui.theme);

  const submit = (opts: { readonly mergeIntoTaskId?: number; readonly forceNew?: boolean }): void => {
    if (busy) return;
    setBusy(true);
    setError(null);
    const params: TrackIssueSubmitParams = {
      messageId: message.id,
      text: message.text,
      spaceId,
      channelId: roomId,
      ...(opts.mergeIntoTaskId != null ? { mergeIntoTaskId: opts.mergeIntoTaskId } : {}),
      ...(opts.forceNew !== undefined ? { forceNew: opts.forceNew } : {}),
    };

    const run = async (): Promise<void> => {
      if (onTrack) {
        await onTrack(params);
      } else if (host) {
        await host.api.issues.track({
          text: params.text,
          channelId: params.channelId,
          messageId: params.messageId,
          ...(params.spaceId != null ? { spaceId: params.spaceId } : {}),
          ...(params.mergeIntoTaskId != null ? { mergeIntoTaskId: params.mergeIntoTaskId } : {}),
          ...(params.forceNew !== undefined ? { forceNew: params.forceNew } : {}),
        });
        await host.refreshState?.();
      } else {
        throw new Error("Tracking an issue requires a host bridge or onTrack callback.");
      }
    };

    run()
      .then(() => {
        onClose();
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Could not track this issue");
      })
      .finally(() => {
        setBusy(false);
      });
  };

  return (
    <ui.Sheet visible title="Track in # issues" onClose={onClose}>
      <ui.View testID="track-issue-sheet" style={{ gap: 10 }}>
        <ui.Text numberOfLines={4} style={{ fontSize: 16, lineHeight: 22, fontWeight: "500", color: theme.colors.text }}>
          {message.text.trim()}
        </ui.Text>

        {checking ? (
          <ui.View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 12 }}>
            <ui.Icon name="search-outline" size={16} color={theme.colors.textSecondary} />
            <ui.Text style={{ fontSize: 15, color: theme.colors.textSecondary }}>Checking open issues…</ui.Text>
          </ui.View>
        ) : duplicate ? (
          <ui.View style={{ gap: 10 }}>
            <ui.View
              style={{
                borderWidth: 1,
                borderRadius: theme.radius.lg,
                paddingHorizontal: 14,
                paddingVertical: 12,
                gap: 3,
                backgroundColor: theme.colors.surfaceL2,
                borderColor: theme.colors.borderDefault,
              }}
            >
              <ui.Text style={{ fontSize: 13, fontWeight: "600", color: theme.warm.waitingInk }}>{`Sounds like ${duplicate.key}`}</ui.Text>
              <ui.Text numberOfLines={2} style={{ fontSize: 15, fontWeight: "600", lineHeight: 21, color: theme.colors.text }}>
                {duplicate.title}
              </ui.Text>
            </ui.View>
            <ui.Pressable
              testID="track-dup-merge"
              disabled={busy}
              onPress={() => submit({ mergeIntoTaskId: duplicate.id })}
              accessibilityRole="button"
              accessibilityLabel="Same thing"
              style={({ pressed }) => ({
                height: 52,
                borderRadius: theme.radius.pill,
                alignItems: "center",
                justifyContent: "center",
                paddingHorizontal: 16,
                backgroundColor: pressed ? theme.warm.sunPressed : theme.warm.sun,
                opacity: busy ? 0.55 : 1,
              })}
            >
              <ui.Text style={{ fontSize: 16, fontWeight: "600", color: theme.warm.sunInk }}>Same thing</ui.Text>
            </ui.Pressable>
            <ui.Pressable
              testID="track-dup-new"
              disabled={busy}
              onPress={() => submit({ forceNew: true })}
              accessibilityRole="button"
              accessibilityLabel="It is new"
              style={({ pressed }) => ({
                height: 52,
                borderRadius: theme.radius.pill,
                borderWidth: 1,
                borderColor: theme.colors.borderDefault,
                alignItems: "center",
                justifyContent: "center",
                paddingHorizontal: 16,
                backgroundColor: pressed ? theme.colors.surfaceL3 : "transparent",
                opacity: busy ? 0.55 : 1,
              })}
            >
              <ui.Text style={{ fontSize: 16, fontWeight: "600", color: theme.colors.text }}>It is new</ui.Text>
            </ui.Pressable>
          </ui.View>
        ) : (
          <ui.Pressable
            testID="track-issue-confirm"
            disabled={busy}
            onPress={() => submit({ forceNew: false })}
            accessibilityRole="button"
            accessibilityLabel="Track it in # issues"
            style={({ pressed }) => ({
              height: 52,
              borderRadius: theme.radius.pill,
              alignItems: "center",
              justifyContent: "center",
              paddingHorizontal: 16,
              backgroundColor: pressed ? theme.warm.sunPressed : theme.warm.sun,
              opacity: busy ? 0.55 : 1,
            })}
          >
            <ui.Text style={{ fontSize: 16, fontWeight: "600", color: theme.warm.sunInk }}>
              {busy ? "Tracking…" : "Track it in # issues"}
            </ui.Text>
          </ui.Pressable>
        )}

        {error ? (
          <ui.Text variant="footnote" tone="danger" align="center">
            {error}
          </ui.Text>
        ) : null}

        <ui.Pressable
          testID="track-issue-cancel"
          disabled={busy}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Cancel"
          style={({ pressed }) => ({
            height: 50,
            borderRadius: theme.radius.pill,
            borderWidth: 1,
            borderColor: theme.colors.borderDefault,
            alignItems: "center",
            justifyContent: "center",
            paddingHorizontal: 16,
            backgroundColor: pressed ? theme.colors.surfaceL3 : "transparent",
          })}
        >
          <ui.Text style={{ fontSize: 16, fontWeight: "600", color: theme.colors.text }}>Cancel</ui.Text>
        </ui.Pressable>
      </ui.View>
    </ui.Sheet>
  );
}

export default TrackIssueSheet;
