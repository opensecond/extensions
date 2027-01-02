import { useEffect, useState } from "react";
import { cn, useAgentsDesktopHost, useAgentsDesktopUiKit, type AgentsDesktopHost, type AgentsDesktopUiKit } from "./types.js";

export interface BotHatchedBlockData {
  kind: "bot_hatched";
  agentId: string;
  name: string;
  avatar?: string | null;
  accent?: string | null;
  purpose: string;
  dmRoomId?: number | null;
  suggestedConnector?: string | null;
}

export const HATCH_SUGGESTION_CHIPS: readonly string[] = [
  "Watch my Stripe account and alert me on churn",
  "Review open PRs every morning and flag risks",
  "Summarize urgent inbox threads and calendar conflicts",
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readNonEmptyString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function readOptionalNullableString(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  return typeof value === "string" ? value : undefined;
}

function readOptionalNullablePositiveInt(value: unknown): number | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : undefined;
}

/** Safely normalizes a raw flat or `{ kind, payload }` `bot_hatched` message block. */
export function parseBotHatchedBlock(raw: unknown): BotHatchedBlockData | null {
  if (!isRecord(raw) || raw.kind !== "bot_hatched") return null;
  const obj = "payload" in raw && raw.payload !== undefined ? (isRecord(raw.payload) ? raw.payload : null) : raw;
  if (!obj) return null;

  const agentId = readNonEmptyString(obj.agentId);
  const name = readNonEmptyString(obj.name);
  const purpose = readNonEmptyString(obj.purpose);
  if (!agentId || !name || !purpose) return null;

  const result: BotHatchedBlockData = {
    kind: "bot_hatched",
    agentId,
    name,
    purpose,
  };
  const avatar = readOptionalNullableString(obj.avatar);
  if (avatar !== undefined) result.avatar = avatar;
  const accent = readOptionalNullableString(obj.accent);
  if (accent !== undefined) result.accent = accent;
  const dmRoomId = readOptionalNullablePositiveInt(obj.dmRoomId);
  if (dmRoomId !== undefined) result.dmRoomId = dmRoomId;
  const suggestedConnector = readOptionalNullableString(obj.suggestedConnector);
  if (suggestedConnector !== undefined) result.suggestedConnector = suggestedConnector;
  return result;
}

export interface BotHatchedCardProps {
  payload: unknown;
  onOpenRoom?: (roomId: number) => void;
  onOpenConnections?: () => void;
  onLater?: () => void;
  testIdPrefix?: string;
  ui?: Partial<AgentsDesktopUiKit>;
}

const CARD = "overflow-hidden rounded-[var(--eh-radius-lg)] border border-[var(--eh-border)] bg-[var(--eh-card-bg)]";

/** Inline confirmation card rendered after hatching a new bot. */
export function BotHatchedCard({
  payload,
  onOpenRoom,
  onOpenConnections,
  onLater,
  testIdPrefix = "bot-hatched",
  ui: uiOverride,
}: BotHatchedCardProps) {
  const { Button, Icon } = useAgentsDesktopUiKit(uiOverride);
  const data = parseBotHatchedBlock({ kind: "bot_hatched", payload });
  const [dismissed, setDismissed] = useState(false);
  if (!data) return null;
  return (
    <div
      data-testid={testIdPrefix === "bot-hatched" ? "bot-hatched-block" : testIdPrefix}
      className={cn(CARD, "flex flex-col gap-2.5 px-3.5 py-3")}
    >
      <div className="flex items-center gap-3">
        <span
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--eh-cta)] text-list font-semibold text-[var(--eh-cta-fg)]"
          style={data.accent ? { backgroundColor: data.accent } : undefined}
        >
          {data.avatar?.trim() || data.name.charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-list font-semibold text-[var(--eh-text)]">{data.name}</div>
          <div className="text-caption text-[var(--eh-text-muted)]">{data.purpose}</div>
        </div>
      </div>
      {!dismissed && (
        <div className="flex flex-wrap items-center gap-2">
          {data.suggestedConnector && (
            <Button
              size="sm"
              variant="secondary"
              data-testid={`${testIdPrefix}-connect`}
              iconLeft={<Icon name="plug" className="h-3.5 w-3.5" />}
              onClick={() => onOpenConnections?.()}
            >
              Connect
            </Button>
          )}
          {typeof data.dmRoomId === "number" && (
            <Button size="sm" variant="primary" data-testid={`${testIdPrefix}-open-chat`} onClick={() => onOpenRoom?.(data.dmRoomId!)}>
              Open chat
            </Button>
          )}
          <Button
            size="sm"
            variant="ghost"
            data-testid={`${testIdPrefix}-later`}
            onClick={() => (onLater ? onLater() : setDismissed(true))}
          >
            Later
          </Button>
        </div>
      )}
    </div>
  );
}

export interface HatchBotDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  roomId?: number | null;
  host?: AgentsDesktopHost;
  ui?: Partial<AgentsDesktopUiKit>;
}

/** Zero-form bot creation dialog triggered from the `+ New bot` footer in the `@` mention list. */
export function HatchBotDialog({ open, onOpenChange, roomId, host: hostOverride, ui: uiOverride }: HatchBotDialogProps) {
  const host = useAgentsDesktopHost(hostOverride);
  const { Button, Dialog, Input } = useAgentsDesktopUiKit(uiOverride);
  const rooms = host.rooms ?? host.state?.rooms ?? [];
  const spaceId = roomId != null ? rooms.find((r) => r.id === roomId)?.space : host.activeSpaceId;

  const [prompt, setPrompt] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hatched, setHatched] = useState<BotHatchedBlockData | null>(null);

  useEffect(() => {
    if (!open) return;
    setPrompt("");
    setSubmitting(false);
    setError(null);
    setHatched(null);
  }, [open]);

  const submit = async () => {
    const clean = prompt.trim();
    if (!clean || submitting) return;
    if (!host.api?.hatch) {
      setError("Connect to a server to create a bot.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await host.api.hatch({
        prompt: clean,
        ...(typeof spaceId === "number" ? { spaceId } : {}),
        ...(typeof roomId === "number" && roomId > 0 ? { roomId } : {}),
      });
      const parsed = parseBotHatchedBlock({ kind: "bot_hatched", payload: res.block }) ?? {
        kind: "bot_hatched" as const,
        agentId: res.agent.id,
        name: res.agent.name,
        purpose: clean,
        dmRoomId: res.dmRoomId,
      };
      setHatched({ ...parsed, dmRoomId: parsed.dmRoomId ?? res.dmRoomId });
      if (host.refreshRoomState) {
        host.refreshRoomState(roomId ?? undefined).catch(() => undefined);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not create bot.";
      setError(message);
      host.toast?.({ title: "Could not create bot", description: message, tone: "danger" });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => !submitting && onOpenChange(next)}
      title="New bot"
      description="What should your new bot do?"
      footer={
        hatched ? undefined : (
          <>
            <Button variant="ghost" disabled={submitting} onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={submitting}
              disabled={!prompt.trim()}
              data-testid="hatch-bot-submit"
              onClick={() => {
                submit().catch(() => undefined);
              }}
            >
              Create bot
            </Button>
          </>
        )
      }
    >
      {hatched ? (
        <BotHatchedCard
          payload={hatched}
          ui={uiOverride}
          onOpenRoom={(targetRoomId) => {
            onOpenChange(false);
            host.openRoom?.(targetRoomId);
          }}
          onOpenConnections={() => {
            onOpenChange(false);
            host.openConnections?.();
          }}
          onLater={() => onOpenChange(false)}
          testIdPrefix="hatch-bot"
        />
      ) : (
        <div data-testid="hatch-bot-dialog" className="flex flex-col gap-3">
          <Input
            label="Prompt"
            data-testid="hatch-bot-input"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                submit().catch(() => undefined);
              }
            }}
            placeholder="Describe what this bot should handle…"
          />
          <div className="flex flex-wrap gap-1.5">
            {HATCH_SUGGESTION_CHIPS.map((chip) => (
              <button
                key={chip}
                type="button"
                data-testid="hatch-suggestion-chip"
                onClick={() => setPrompt(chip)}
                className="rounded-full border border-[var(--eh-border)] bg-[var(--eh-surface-raised)] px-2.5 py-1 text-left text-caption text-[var(--eh-text-muted)] hover:text-[var(--eh-text)]"
              >
                {chip}
              </button>
            ))}
          </div>
          {error && (
            <div
              data-testid="hatch-bot-error"
              className="rounded-[var(--eh-radius-md)] bg-[var(--eh-danger-soft)] px-3 py-2 text-caption text-[var(--eh-danger-text)]"
            >
              {error}
            </div>
          )}
        </div>
      )}
    </Dialog>
  );
}
