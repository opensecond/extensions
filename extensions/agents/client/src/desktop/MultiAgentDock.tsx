import { useState } from "react";
import type { TeammateRole } from "./cast.js";
import { CastTile } from "./TeammateAvatar.js";
import { useAgentsDesktopHost, useAgentsDesktopUiKit, type AgentsDesktopHost, type AgentsDesktopUiKit } from "./types.js";

/** A teammate with something to say that it holds until you ask (W4.3). */
export interface RaisedHand {
  id: string;
  name: string;
  role: TeammateRole;
  /** "found something", "has a different view". */
  what: string;
  /** Its own chat, where "Hear it" takes you. */
  room: number;
}

export const DEMO_RAISED_HANDS: readonly RaisedHand[] = [
  { id: "coder", name: "Coder", role: "coder", what: "found something", room: 11 },
  { id: "everyday", name: "Everyday", role: "everyday", what: "has a different view", room: 13 },
];

export interface AddTeammateAskProps {
  name: string;
  role: TeammateRole;
  /** The chat it would join ("Home & Reno"), or null in a thread, where it joins as a guest. */
  channelLabel: string | null;
  onOnce: () => void;
  onAdd: () => void;
  ui?: Partial<AgentsDesktopUiKit>;
}

/**
 * Inline ask just above the composer when mentioning a teammate not yet in the chat.
 */
export function AddTeammateAsk({ name, role, channelLabel, onOnce, onAdd, ui: uiOverride }: AddTeammateAskProps) {
  const { Button } = useAgentsDesktopUiKit(uiOverride);
  const title = channelLabel ? `Add ${name} to ${channelLabel}?` : `Invite ${name} to this thread?`;
  return (
    <section
      role="dialog"
      aria-label={title}
      data-testid="mention-add-agent"
      className="mx-auto mb-3 flex w-full max-w-column items-center gap-3.5 rounded-[18px] border border-[var(--eh-border-subtle)] bg-[var(--eh-sidebar-bg)] px-4 py-3.5"
    >
      <CastTile role={role} size={36} radius={11} />
      <div className="min-w-0 flex-1">
        <b className="block text-list font-semibold text-[var(--eh-text)]">{title}</b>
        <p className="mt-0.5 text-meta text-[var(--eh-text-muted)]">
          {channelLabel
            ? "It will read this chat from now on and answer when you @ it. It won\u2019t see your other chats."
            : "It joins as a guest here only, and answers when you @ it."}
        </p>
      </div>
      <Button size="sm" variant="secondary" data-testid="mention-add-agent-once" onClick={onOnce}>
        Just this once
      </Button>
      <Button size="sm" variant="yes" data-testid="mention-add-agent-confirm" onClick={onAdd}>
        {channelLabel ? `Yes, add ${name}` : `Yes, invite ${name}`}
      </Button>
    </section>
  );
}

export interface MultiAgentDockProps {
  roomName: string;
  hands?: readonly RaisedHand[];
  host?: AgentsDesktopHost;
  ui?: Partial<AgentsDesktopUiKit>;
}

/**
 * Over the composer in a chat with several teammates (W4.3): the ask to add the teammate just
 * @mentioned, and the raised hands of teammates who have something to say and stay quiet until asked.
 */
export function MultiAgentDock({ roomName, hands = DEMO_RAISED_HANDS, host: hostOverride, ui: uiOverride }: MultiAgentDockProps) {
  const host = useAgentsDesktopHost(hostOverride);
  const { Icon } = useAgentsDesktopUiKit(uiOverride);
  const [asking, setAsking] = useState(true);
  return (
    <div className="ma-dock" data-testid="multi-agent-dock">
      {asking && (
        <AddTeammateAsk
          name="Guard"
          role="guard"
          channelLabel={roomName}
          ui={uiOverride}
          onOnce={() => setAsking(false)}
          onAdd={() => setAsking(false)}
        />
      )}
      <div className="ma-hands" role="group" aria-label="Raised hands" data-testid="raised-hands">
        <span className="ma-hand-ic" aria-hidden="true">
          <Icon name="hand" className="h-[18px] w-[18px]" />
        </span>
        {hands.map((h) => (
          <button
            key={h.id}
            type="button"
            className="ma-chip face"
            data-testid={`raised-hand-${h.id}`}
            onClick={() => host.openRoom?.(h.room)}
          >
            <CastTile role={h.role} size={22} radius={7} />
            <b>{h.name}</b> {h.what} · <u>Hear it</u>
          </button>
        ))}
        <span className="ma-quiet">Quiet until you ask</span>
      </div>
    </div>
  );
}
