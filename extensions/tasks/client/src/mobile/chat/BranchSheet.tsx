import { useState } from "react";
import type { ChatMsg } from "@opensecond/api-types";
import { resolveTasksMobileTheme, useOptionalTasksMobileHost, type TasksMobileHostBridge, type TasksMobileUiKit } from "../host.js";

/** Proposes a concise default thread title from a parent message's text. */
export function branchTitleFromText(text: string): string {
  const first =
    text
      .split("\n")
      .map((l) => l.trim())
      .find((l) => l.length > 0) ?? "Follow-up thread";
  const cleaned = first.replace(/^[#*\->\s]+/, "");
  const title = cleaned.length > 0 ? cleaned : first;
  return title.length > 80 ? `${title.slice(0, 80)}…` : title;
}

/** Props for [`BranchSheet`]. */
export interface BranchSheetProps {
  readonly message: ChatMsg | null;
  readonly host?: TasksMobileHostBridge;
  readonly ui?: TasksMobileUiKit;
  readonly onBranch?: (
    messageId: number,
    request: { readonly title?: string; readonly brief?: string; readonly start?: boolean },
  ) => Promise<{ readonly room: number }>;
  readonly onClose: () => void;
  readonly onBranched: (room: number) => void;
}

/** Sheet for branching a chat message into a tracked task and anchored thread. */
export function BranchSheet({ message, host, ui, onBranch, onClose, onBranched }: BranchSheetProps) {
  if (message === null) return null;
  return (
    <BranchSheetBody key={message.id} message={message} host={host} ui={ui} onBranch={onBranch} onClose={onClose} onBranched={onBranched} />
  );
}

function BranchSheetBody({
  message,
  host: hostOverride,
  ui: uiProp,
  onBranch,
  onClose,
  onBranched,
}: {
  readonly message: ChatMsg;
  readonly host?: TasksMobileHostBridge;
  readonly ui?: TasksMobileUiKit;
  readonly onBranch?: BranchSheetProps["onBranch"];
  readonly onClose: () => void;
  readonly onBranched: (room: number) => void;
}) {
  const host = useOptionalTasksMobileHost(hostOverride);
  const ui = uiProp ?? host?.ui;
  const [title, setTitle] = useState(() => branchTitleFromText(message.text));
  const [brief, setBrief] = useState("");
  const [start, setStart] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!ui) return null;
  const theme = resolveTasksMobileTheme(ui.theme);

  const submit = (): void => {
    const trimmedTitle = title.trim();
    if (!trimmedTitle || busy) return;
    setBusy(true);
    setError(null);
    const trimmedBrief = brief.trim();
    const request = {
      title: trimmedTitle,
      ...(trimmedBrief.length > 0 ? { brief: trimmedBrief } : {}),
      start,
    };

    const run = async (): Promise<{ readonly room: number }> => {
      if (onBranch) return onBranch(message.id, request);
      if (host?.onBranchMessage) return host.onBranchMessage(message.id, request);
      if (host?.http) {
        return host.http.post<{ readonly room: number }>(`/api/messages/${encodeURIComponent(String(message.id))}/branch`, request);
      }
      throw new Error("Branching requires a host HTTP client or onBranch callback.");
    };

    run()
      .then((reply) => {
        if (host?.refreshState) {
          host.refreshState().catch(() => undefined);
        }
        onClose();
        onBranched(reply.room);
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Couldn't branch thread");
      })
      .finally(() => {
        setBusy(false);
      });
  };

  return (
    <ui.Sheet visible title="Branch as thread" onClose={onClose}>
      <ui.View testID="branch-sheet" style={{ gap: theme.spacing.md }}>
        <ui.View style={{ gap: theme.spacing.xs }}>
          <ui.Text variant="caption" tone="secondary">
            Title
          </ui.Text>
          <ui.TextInput
            testID="branch-sheet-title"
            value={title}
            onChangeText={setTitle}
            placeholder="Thread title"
            placeholderTextColor={theme.colors.textTertiary}
            accessibilityLabel="Thread title"
            style={{
              borderWidth: 1,
              borderColor: theme.colors.borderDefault,
              backgroundColor: theme.colors.background,
              borderRadius: theme.radius.md,
              paddingHorizontal: 12,
              paddingVertical: 10,
              fontSize: 15,
              color: theme.colors.text,
            }}
          />
        </ui.View>

        <ui.View style={{ gap: theme.spacing.xs }}>
          <ui.Text variant="caption" tone="secondary">
            Brief (optional)
          </ui.Text>
          <ui.TextInput
            testID="branch-sheet-brief"
            value={brief}
            onChangeText={setBrief}
            multiline
            placeholder="Extra instructions"
            placeholderTextColor={theme.colors.textTertiary}
            accessibilityLabel="Extra instructions"
            style={{
              borderWidth: 1,
              borderColor: theme.colors.borderDefault,
              backgroundColor: theme.colors.background,
              borderRadius: theme.radius.md,
              paddingHorizontal: 12,
              paddingVertical: 10,
              minHeight: 72,
              fontSize: 15,
              color: theme.colors.text,
            }}
          />
        </ui.View>

        <ui.View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: theme.spacing.sm }}>
          <ui.Text variant="callout">Start worker immediately</ui.Text>
          {ui.Toggle ? (
            <ui.Toggle value={start} onChange={setStart} label="Start worker immediately" disabled={busy} />
          ) : (
            <ui.Chip
              label={start ? "On" : "Off"}
              tone={start ? "accent" : "neutral"}
              selected={start}
              onPress={() => setStart((v) => !v)}
            />
          )}
        </ui.View>

        {error ? (
          <ui.Text variant="footnote" tone="danger">
            {error}
          </ui.Text>
        ) : null}

        <ui.View style={{ flexDirection: "row", justifyContent: "flex-end", alignItems: "center", gap: theme.spacing.sm }}>
          <ui.Button label="Cancel" variant="plain" disabled={busy} onPress={onClose} />
          <ui.Button label="Branch as thread" onPress={submit} loading={busy} disabled={title.trim() === "" || busy} />
        </ui.View>
      </ui.View>
    </ui.Sheet>
  );
}

export default BranchSheet;
