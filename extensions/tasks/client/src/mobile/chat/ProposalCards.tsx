import { useState } from "react";
import type { TaskProposal } from "@opensecond/api-types";
import { settleProposal, type RoomProposalAction, type TasksHttpClient } from "../../api.js";
import {
  resolveTasksMobileTheme,
  triggerHostHaptic,
  useOptionalTasksMobileHost,
  type TasksMobileHostBridge,
  type TasksMobileUiKit,
} from "../host.js";
import { proposalLabel, proposalLine, proposalSubtitle } from "./proposals.js";

/** Props for [`ProposalCards`]. */
export interface ProposalCardsProps {
  readonly room: number;
  readonly proposals: readonly TaskProposal[];
  readonly host?: TasksMobileHostBridge;
  readonly ui?: TasksMobileUiKit;
  readonly http?: Pick<TasksHttpClient, "post">;
  readonly onSettle?: (roomId: number, proposalId: number, action: RoomProposalAction) => Promise<TaskProposal | void>;
  readonly onOpenThread?: (room: number) => void;
  readonly onOpenTask?: (taskId: number, threadRoom: number | null) => void;
}

/**
 * Assistant-proposed tasks rendered under a chat answer: a tile, title and subtitle, a sun Waiting pill while pending,
 * scope preview box, and Not now / Start actions. Start transitions in place to "Started · View thread";
 * Not now folds to a muted "Skipped" line.
 */
export function ProposalCards({
  room,
  proposals,
  host: hostOverride,
  ui: uiProp,
  http: httpProp,
  onSettle,
  onOpenThread,
  onOpenTask,
}: ProposalCardsProps) {
  const host = useOptionalTasksMobileHost(hostOverride);
  const ui = uiProp ?? host?.ui;
  const http = httpProp ?? host?.http;
  const [settled, setSettled] = useState<Readonly<Record<number, TaskProposal>>>({});
  const [busy, setBusy] = useState<{ readonly id: number; readonly action: RoomProposalAction } | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!ui || proposals.length === 0) return null;
  const theme = resolveTasksMobileTheme(ui.theme);

  const handleSettle = (proposal: TaskProposal, action: RoomProposalAction): void => {
    if (busy) return;
    setBusy({ id: proposal.id, action });
    setError(null);
    if (host) triggerHostHaptic(host, "select");

    const run = async (): Promise<void> => {
      if (onSettle) {
        const next = await onSettle(room, proposal.id, action);
        if (next) {
          setSettled((cur) => ({ ...cur, [proposal.id]: next }));
        } else {
          setSettled((cur) => ({ ...cur, [proposal.id]: { ...proposal, state: action === "start" ? "started" : "dismissed" } }));
        }
      } else if (http) {
        const reply = await settleProposal(http, room, proposal.id, action);
        setSettled((cur) => ({ ...cur, [proposal.id]: reply.proposal }));
      } else {
        throw new Error("Proposal settlement requires a host HTTP client or onSettle callback.");
      }
      await host?.refreshState?.();
    };

    run()
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Could not update proposal");
      })
      .finally(() => {
        setBusy(null);
      });
  };

  return (
    <ui.View style={{ alignSelf: "stretch", gap: 10 }}>
      {proposals.map((given) => {
        const p = settled[given.id] ?? given;
        if (p.state === "dismissed") {
          return (
            <ui.Text key={p.id} testID={`proposal-${p.id}`} variant="footnote" tone="tertiary" numberOfLines={1}>
              {`Skipped · ${p.title}`}
            </ui.Text>
          );
        }
        const thread = p.threadRoom ?? null;
        const waiting = p.state !== "started";
        const line = proposalLine(p);

        return (
          <ui.Card
            key={p.id}
            testID={`proposal-${p.id}`}
            style={{
              padding: 14,
              borderRadius: 24,
              borderWidth: 1,
              borderColor: theme.colors.borderDefault,
              backgroundColor: theme.colors.surface,
              gap: 10,
            }}
          >
            <ui.View style={{ flexDirection: "row", alignItems: "center", gap: 11 }}>
              <ui.View
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 11,
                  borderWidth: 1,
                  borderColor: theme.colors.borderDefault,
                  backgroundColor: theme.colors.surfaceL2,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <ui.Icon name={p.kind === "routine" ? "time-outline" : "chatbubbles-outline"} size={19} color={theme.colors.text} />
              </ui.View>
              <ui.View style={{ flex: 1, minWidth: 0 }}>
                <ui.Text numberOfLines={2} style={{ fontSize: 15, lineHeight: 20, fontWeight: "600", color: theme.colors.text }}>
                  {p.title}
                </ui.Text>
                <ui.Text numberOfLines={1} style={{ fontSize: 13, lineHeight: 17, color: theme.colors.textSecondary }}>
                  {proposalSubtitle(p)}
                </ui.Text>
              </ui.View>
              {waiting ? (
                <ui.View
                  testID={`proposal-waiting-${p.id}`}
                  accessibilityLabel={`${proposalLabel(p).toLowerCase()}: ${p.title}`}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 6,
                    height: 24,
                    borderRadius: theme.radius.pill,
                    borderWidth: 1,
                    paddingHorizontal: 9,
                    backgroundColor: theme.warm.sunFill,
                    borderColor: theme.warm.sunLine,
                  }}
                >
                  <ui.View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: theme.warm.sun }} />
                  <ui.Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "600", color: theme.warm.waitingInk }}>Waiting</ui.Text>
                </ui.View>
              ) : null}
            </ui.View>

            {line && line !== p.title ? (
              <ui.View
                style={{
                  borderRadius: 14,
                  borderWidth: 1,
                  borderColor: theme.colors.borderDefault,
                  backgroundColor: theme.colors.surfaceL2,
                  paddingHorizontal: 12,
                  paddingVertical: 9,
                }}
              >
                <ui.Text numberOfLines={3} style={{ fontSize: 13, lineHeight: 18, color: theme.colors.textSecondary }}>
                  {line}
                </ui.Text>
              </ui.View>
            ) : null}

            {p.state === "started" ? (
              <ui.Pressable
                testID={`proposal-view-${p.id}`}
                disabled={typeof thread !== "number" && typeof p.taskId !== "number"}
                onPress={() => {
                  if (typeof thread === "number") {
                    if (onOpenThread) {
                      onOpenThread(thread);
                      return;
                    }
                    if (host?.onOpenThread) {
                      host.onOpenThread(thread, { push: true });
                      return;
                    }
                  }
                  if (typeof p.taskId === "number") {
                    if (onOpenTask) {
                      onOpenTask(p.taskId, thread);
                      return;
                    }
                    host?.onOpenTask?.(p.taskId, thread);
                  }
                }}
                accessibilityRole="button"
                accessibilityHint="Opens this thread"
                style={({ pressed }) => ({
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 5,
                  paddingTop: 4,
                  opacity: pressed ? 0.7 : 1,
                })}
              >
                <ui.Icon name="checkmark" size={14} color={theme.colors.done} />
                <ui.Text variant="footnote" tone="secondary">
                  Started ·
                </ui.Text>
                <ui.Text variant="footnote" weight="600">
                  View thread
                </ui.Text>
                <ui.Icon name="arrow-forward" size={13} color={theme.colors.text} />
              </ui.Pressable>
            ) : (
              <ui.View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <ui.Pressable
                  testID={`proposal-dismiss-${p.id}`}
                  disabled={busy?.id === p.id}
                  onPress={() => handleSettle(p, "dismiss")}
                  accessibilityRole="button"
                  accessibilityLabel="Not now"
                  style={({ pressed }) => ({
                    height: 44,
                    borderRadius: theme.radius.pill,
                    borderWidth: 1,
                    borderColor: theme.colors.borderHeavy,
                    paddingHorizontal: 18,
                    alignItems: "center",
                    justifyContent: "center",
                    opacity: pressed || busy?.id === p.id ? 0.6 : 1,
                  })}
                >
                  <ui.Text style={{ fontSize: 15, lineHeight: 20, fontWeight: "600", color: theme.colors.text }}>Not now</ui.Text>
                </ui.Pressable>
                <ui.Pressable
                  testID={`proposal-start-${p.id}`}
                  disabled={busy !== null}
                  onPress={() => handleSettle(p, "start")}
                  accessibilityRole="button"
                  accessibilityLabel="Start"
                  accessibilityState={{ busy: busy?.id === p.id && busy.action === "start" }}
                  style={({ pressed }) => ({
                    flex: 1,
                    height: 44,
                    borderRadius: theme.radius.pill,
                    paddingHorizontal: 18,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: pressed ? theme.warm.sunPressed : theme.warm.sun,
                    opacity: busy !== null && busy.id !== p.id ? 0.6 : 1,
                  })}
                >
                  <ui.Text style={{ fontSize: 15, lineHeight: 20, fontWeight: "600", color: theme.warm.sunInk }}>
                    {busy?.id === p.id && busy.action === "start" ? "Starting…" : "Start"}
                  </ui.Text>
                </ui.Pressable>
              </ui.View>
            )}
          </ui.Card>
        );
      })}
      {error ? (
        <ui.Text variant="footnote" tone="danger">
          {error}
        </ui.Text>
      ) : null}
    </ui.View>
  );
}

export default ProposalCards;
