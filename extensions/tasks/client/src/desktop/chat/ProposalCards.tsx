import { useState } from "react";
import type { ChatMsg, TaskProposal } from "@opensecond/api-types";
import { RADII, TYPOGRAPHY } from "@opensecond/design-tokens";
import { useTasksDesktopHost, type TasksDesktopHostBridge } from "../host.js";
import { DesktopButton, DesktopCard } from "../primitives.js";
import { TASKS_TOKENS } from "../theme.js";

export interface ProposalCardsProps {
  readonly message: ChatMsg;
  readonly roomId: number;
  readonly host?: TasksDesktopHostBridge;
  readonly onSettled?: (proposal: TaskProposal) => void;
}

/** Inline cards for assistant-proposed tasks/routines: Start or Not now, then Started · View thread or Skipped. */
export function ProposalCards({ message, roomId, host: hostProp, onSettled }: ProposalCardsProps) {
  const { api, ui, actions, isPreview } = useTasksDesktopHost(hostProp);
  const [busy, setBusy] = useState<string | null>(null);
  const [localProposals, setLocalProposals] = useState<Record<number, TaskProposal>>({});

  const proposals = message.proposals ?? [];
  if (proposals.length === 0) return null;

  const settle = (proposal: TaskProposal, action: "start" | "dismiss") => {
    if (busy !== null) return;
    setBusy(`${action}:${proposal.id}`);
    const run = async (): Promise<TaskProposal> => {
      if (isPreview || !api) {
        return action === "start"
          ? { ...proposal, state: "started", taskKey: `T-${900 + proposal.id}`, threadRoom: roomId }
          : { ...proposal, state: "dismissed" };
      }
      const reply = await api.proposals.settle(roomId, proposal.id, action);
      return reply.proposal;
    };

    run()
      .then((next) => {
        setLocalProposals((prev) => ({ ...prev, [next.id]: next }));
        onSettled?.(next);
        actions.refreshState?.(roomId).catch(() => undefined);
      })
      .catch(() => {
        ui.notify({ title: "Couldn't reach the server", tone: "danger" });
      })
      .finally(() => {
        setBusy(null);
      });
  };

  return (
    <div data-testid={`proposal-cards-${message.id}`} style={{ display: "flex", maxWidth: 520, flexDirection: "column", gap: 8 }}>
      {proposals.map((raw) => {
        const p = localProposals[raw.id] ?? raw;
        if (p.state === "dismissed") {
          return (
            <p
              key={p.id}
              data-testid={`proposal-skipped-${p.id}`}
              style={{
                margin: 0,
                fontSize: TYPOGRAPHY.caption.fontSize,
                color: TASKS_TOKENS.textFaint,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              Skipped · {p.title}
            </p>
          );
        }

        return (
          <DesktopCard
            key={p.id}
            testId={`proposal-card-${p.id}`}
            style={{ display: "flex", flexDirection: "column", gap: 4, padding: "10px 14px", borderRadius: RADII.lg }}
          >
            <span
              style={{
                fontSize: TYPOGRAPHY.micro.fontSize,
                fontWeight: 600,
                textTransform: "uppercase",
                letterSpacing: "0.04em",
                color: TASKS_TOKENS.textFaint,
              }}
            >
              Proposed {p.kind === "routine" ? "routine" : "thread"}
            </span>
            <div style={{ fontSize: TYPOGRAPHY.bodyStrong.fontSize, fontWeight: 600, color: TASKS_TOKENS.text }}>{p.title}</div>
            {p.scope || p.summary ? (
              <div style={{ fontSize: TYPOGRAPHY.caption.fontSize, color: TASKS_TOKENS.textMuted }}>{p.scope ?? p.summary}</div>
            ) : null}

            {p.state === "started" ? (
              <div style={{ paddingTop: 4 }}>
                <DesktopButton
                  variant="link"
                  testId={`proposal-open-${p.id}`}
                  onClick={() => {
                    if (p.taskId != null && actions.openThread) {
                      actions.openThread({ kind: "task", taskId: p.taskId, roomId });
                    } else if (p.threadRoom != null) {
                      if (actions.openThread) {
                        actions.openThread({ kind: "threadRoom", threadRoomId: p.threadRoom, hostRoomId: roomId });
                      } else {
                        actions.openRoom(p.threadRoom);
                      }
                    } else {
                      actions.openRoom(roomId);
                    }
                  }}
                >
                  Started · View thread →
                </DesktopButton>
              </div>
            ) : (
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 6, paddingTop: 6 }}>
                <DesktopButton
                  variant="ghost"
                  testId={`proposal-dismiss-${p.id}`}
                  disabled={busy !== null}
                  onClick={() => settle(p, "dismiss")}
                >
                  Not now
                </DesktopButton>
                <DesktopButton
                  variant="primary"
                  testId={`proposal-start-${p.id}`}
                  disabled={busy !== null}
                  onClick={() => settle(p, "start")}
                >
                  {busy === `start:${p.id}` ? "Starting…" : "Start"}
                </DesktopButton>
              </div>
            )}
          </DesktopCard>
        );
      })}
    </div>
  );
}
