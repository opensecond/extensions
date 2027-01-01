import type { ReactNode } from "react";
import type { ChatMsg, MessageBlock, RoomRow } from "@opensecond/api-types";
import { TASKS_MESSAGE_BLOCK_KINDS, type TasksMessageBlockKind } from "../model.js";
import {
  TASKS_MOBILE_ROUTE_IDS,
  openTasksMobileRoute,
  resolveTasksMobileHost,
  type TasksMobileHostBridge,
  type TasksMobileUiKit,
} from "./host.js";
import { agentWork, summarizeRoomAgentWork } from "./liveWork/agentWork.js";
import { isIssuesChannel } from "./chat/issuesChannel.js";
import { renderTasksMobileMessageBlock } from "./chat/IssueBlocks.js";
import { ProposalCards } from "./chat/ProposalCards.js";
import { ThreadUpdateRow } from "./chat/ThreadUpdateRow.js";
import { isThreadUpdate } from "./chat/threadUpdates.js";
import { IssuesBoardView } from "./screens/IssuesBoardScreen.js";

/** Domain-neutral mode selector item for a room view override (Chat vs Board). */
export interface TasksMobileRoomViewModeOption {
  readonly id: string;
  readonly label: string;
  readonly icon?: string;
}

/** Context supplied by Mobile `ChatScreen` to a `roomViewOverrides` contribution. */
export interface TasksMobileRoomViewOverrideContext {
  readonly roomId: number;
  readonly room: RoomRow | undefined;
  readonly spaceId: number | null;
  readonly topInset?: number;
  readonly bottomInset?: number;
  readonly isThread?: boolean;
  readonly isNewThread?: boolean;
}

/** Structural contract matching Mobile `RoomViewOverrideContribution`. */
export interface TasksMobileRoomViewOverrideContribution {
  readonly id: string;
  readonly defaultMode?: string;
  readonly modes?: readonly TasksMobileRoomViewModeOption[];
  matches(context: TasksMobileRoomViewOverrideContext): boolean;
  renderBody(context: TasksMobileRoomViewOverrideContext, mode: string): ReactNode;
  renderHeaderToggle?(context: TasksMobileRoomViewOverrideContext, mode: string, onChangeMode: (nextMode: string) => void): ReactNode;
}

/** Semantic tone for an avatar decorator status badge. */
export type TasksMobileAvatarDecoratorTone = "neutral" | "accent" | "success" | "warn" | "danger";

/** Lightweight status badge emitted by an `avatarDecorators` contribution. */
export interface TasksMobileAvatarDecoratorBadge {
  readonly count?: number;
  readonly label?: string;
  readonly tone?: TasksMobileAvatarDecoratorTone;
  readonly active?: boolean;
}

/** Context supplied by Mobile `HomeScreen` / `HomeRowView` to an `avatarDecorators` contribution. */
export interface TasksMobileAvatarDecoratorContext {
  readonly roomId: number;
  readonly agentId?: string | null;
  readonly kind?: string;
  readonly isOpen?: boolean;
  readonly onClose?: () => void;
  readonly onPress?: () => void;
}

/** Structural contract matching Mobile `AvatarDecoratorContribution`. */
export interface TasksMobileAvatarDecoratorContribution {
  readonly id: string;
  matches(context: TasksMobileAvatarDecoratorContext): boolean;
  getBadge?(context: TasksMobileAvatarDecoratorContext): TasksMobileAvatarDecoratorBadge | null;
  renderRing?(context: TasksMobileAvatarDecoratorContext): ReactNode;
  renderPopover?(context: TasksMobileAvatarDecoratorContext): ReactNode;
}

/** Context supplied by Mobile `MessageList` / `Bubbles` to a `messageDecorators` contribution. */
export interface TasksMobileMessageDecoratorContext {
  readonly roomId?: number;
  readonly messageId?: number;
  readonly message?: ChatMsg;
  readonly text: string;
  readonly mine: boolean;
  readonly event?: boolean;
  readonly at?: string | null;
  readonly blocks?: readonly MessageBlock[] | null;
  readonly onLink?: (url: string) => void;
  readonly onOpenThread?: (room: number) => void;
}

/** Structural contract matching Mobile `MessageDecoratorContribution`. */
export interface TasksMobileMessageDecoratorContribution {
  readonly id: string;
  matches(context: TasksMobileMessageDecoratorContext): boolean;
  renderFooter?(context: TasksMobileMessageDecoratorContext): ReactNode;
  renderRow?(context: TasksMobileMessageDecoratorContext): ReactNode;
}

/** Context supplied by Mobile message block renderer registry to Tasks block renderers. */
export interface TasksMobileBlockRegistryContext {
  readonly ui?: TasksMobileUiKit;
  readonly messageId?: number;
  readonly onOpenIssue?: (taskId: number, key: string, threadRoom: number | null) => void;
  readonly onPickIssueOption?: (taskId: number, threadRoom: number | null, choice: string) => void;
  readonly onResolveDuplicate?: (messageId: number, action: "merge" | "create_new") => void;
  readonly onOpenTasks?: () => void;
}

/** Renderer callback signature matching `@opensecond/client-kernel` `MessageBlockRenderer`. */
export type TasksMobileMessageBlockRenderer = (block: unknown, context: TasksMobileBlockRegistryContext) => ReactNode;

/** Options passed to [`createTasksMobileContributions`]. */
export interface CreateTasksMobileContributionsOptions {
  readonly getHost: () => TasksMobileHostBridge;
}

/** Ready-to-register Mobile contribution bundle exported by [`createTasksMobileContributions`]. */
export interface TasksMobileContributions {
  readonly roomViewOverrides: readonly TasksMobileRoomViewOverrideContribution[];
  readonly avatarDecorators: readonly TasksMobileAvatarDecoratorContribution[];
  readonly messageDecorators: readonly TasksMobileMessageDecoratorContribution[];
  readonly messageBlockRenderers: Readonly<Record<TasksMessageBlockKind, TasksMobileMessageBlockRenderer>>;
}

/**
 * Builds the complete set of Mobile extension contributions for the Tasks extension:
 * - `roomViewOverrides`: `# issues` channel Chat / Board toggle and finish-line board body
 * - `avatarDecorators`: live-work status badge, ring indicator, and active-work popover sheet on Home rows
 * - `messageDecorators`: parent-chat `ThreadUpdateRow` and `ProposalCards` footers
 * - `messageBlockRenderers`: `issue_card`, `issue_list`, `issue_duplicate`, and `how_tasks_work`
 */
export function createTasksMobileContributions(options: CreateTasksMobileContributionsOptions): TasksMobileContributions {
  const issuesBoardOverride: TasksMobileRoomViewOverrideContribution = {
    id: "tasks.issues_channel_board",
    defaultMode: "board",
    modes: [
      { id: "board", label: "Board", icon: "grid-outline" },
      { id: "chat", label: "Chat", icon: "chatbubbles-outline" },
    ],
    matches(context) {
      if (context.isThread || context.isNewThread) return false;
      return isIssuesChannel(context.room);
    },
    renderBody(context, mode) {
      if (mode !== "board") return null;
      const host = options.getHost();
      return (
        <IssuesBoardView
          host={host}
          roomId={context.roomId}
          spaceId={context.spaceId}
          topInset={context.topInset ?? 0}
          bottomInset={context.bottomInset ?? 0}
        />
      );
    },
    renderHeaderToggle(_context, mode, onChangeMode) {
      const host = options.getHost();
      return (
        <host.ui.Segmented
          options={[
            { value: "board", label: "Board" },
            { value: "chat", label: "Chat" },
          ]}
          value={mode === "chat" ? "chat" : "board"}
          onChange={onChangeMode}
          accessibilityLabel="Issues channel view"
        />
      );
    },
  };

  const liveWorkAvatarDecorator: TasksMobileAvatarDecoratorContribution = {
    id: "tasks.live_work_avatar",
    matches(context) {
      const host = options.getHost();
      const items = agentWork(host.state);
      return items.some((item) => item.room === context.roomId || item.threadRoom === context.roomId);
    },
    getBadge(context) {
      const host = options.getHost();
      const summary = summarizeRoomAgentWork(agentWork(host.state), context.roomId);
      if (!summary.label) return null;
      return {
        count: summary.totalActiveCount > 0 ? summary.totalActiveCount : summary.finishedCount,
        label: summary.label,
        tone: summary.tone,
        active: summary.runningCount > 0,
      };
    },
    renderRing(context) {
      const host = options.getHost();
      const summary = summarizeRoomAgentWork(agentWork(host.state), context.roomId);
      if (!summary.label) return null;
      return <host.ui.Chip label={summary.label} tone={summary.tone} onPress={context.onPress} />;
    },
    renderPopover(context) {
      if (!context.isOpen) return null;
      const rawHost = options.getHost();
      const host = resolveTasksMobileHost(rawHost);
      const items = agentWork(host.state).filter((item) => item.room === context.roomId || item.threadRoom === context.roomId);
      return (
        <host.ui.Sheet visible title="Active work" onClose={context.onClose ?? (() => undefined)}>
          <host.ui.View style={{ gap: host.theme.spacing.xs }}>
            {items.length === 0 ? (
              <host.ui.Text tone="secondary">No active work in this room.</host.ui.Text>
            ) : (
              items.map((item) => (
                <host.ui.ListRow
                  key={item.id}
                  icon={
                    item.state === "waiting"
                      ? "alert-circle-outline"
                      : item.state === "finished"
                        ? "checkmark-circle"
                        : "play-circle-outline"
                  }
                  title={item.title}
                  subtitle={item.step ?? item.statusSummary ?? item.state}
                  onPress={() => {
                    context.onClose?.();
                    if (item.threadRoom != null && host.onOpenThread) {
                      host.onOpenThread(item.threadRoom, { push: true });
                    } else if (item.task != null) {
                      if (host.onOpenTask) host.onOpenTask(item.task, item.threadRoom);
                      else openTasksMobileRoute(host, TASKS_MOBILE_ROUTE_IDS.taskDetail, { id: item.task, threadRoom: item.threadRoom });
                    }
                  }}
                />
              ))
            )}
          </host.ui.View>
        </host.ui.Sheet>
      );
    },
  };

  const threadUpdateDecorator: TasksMobileMessageDecoratorContribution = {
    id: "tasks.thread_update_row",
    matches(context) {
      return Boolean(context.message && isThreadUpdate(context.message));
    },
    renderRow(context) {
      if (!context.message) return null;
      const host = options.getHost();
      return <ThreadUpdateRow host={host} message={context.message} onLink={context.onLink} onOpenThread={context.onOpenThread} />;
    },
  };

  const proposalCardsDecorator: TasksMobileMessageDecoratorContribution = {
    id: "tasks.proposal_cards_footer",
    matches(context) {
      return Boolean(context.roomId != null && context.message?.proposals && context.message.proposals.length > 0);
    },
    renderFooter(context) {
      if (context.roomId == null || !context.message?.proposals?.length) return null;
      const host = options.getHost();
      return <ProposalCards host={host} room={context.roomId} proposals={context.message.proposals} onOpenThread={context.onOpenThread} />;
    },
  };

  const makeBlockRenderer =
    (kind: TasksMessageBlockKind): TasksMobileMessageBlockRenderer =>
    (payload, context) => {
      const host = options.getHost();
      const ui = context.ui ?? host.ui;
      return renderTasksMobileMessageBlock(kind, payload, {
        ui,
        messageId: context.messageId,
        onOpenIssue:
          context.onOpenIssue ??
          ((taskId, key, threadRoom) => {
            if (threadRoom != null && host.onOpenIssue) {
              host.onOpenIssue(threadRoom, key);
            } else if (host.onOpenTask) {
              host.onOpenTask(taskId, threadRoom);
            } else {
              openTasksMobileRoute(host, TASKS_MOBILE_ROUTE_IDS.taskDetail, { id: taskId, threadRoom });
            }
          }),
        onPickIssueOption:
          context.onPickIssueOption ??
          ((taskId, threadRoom, choice) => {
            const resolved = resolveTasksMobileHost(host);
            resolved.api.tasks
              .message(taskId, { text: choice }, threadRoom)
              .then(() => host.refreshState?.())
              .catch(() => undefined);
          }),
        onResolveDuplicate:
          context.onResolveDuplicate ??
          ((messageId, action) => {
            const resolved = resolveTasksMobileHost(host);
            resolved.api.issues
              .resolveDuplicate({ messageId, action })
              .then(() => host.refreshState?.())
              .catch(() => undefined);
          }),
        onOpenTasks: context.onOpenTasks ?? (() => openTasksMobileRoute(host, TASKS_MOBILE_ROUTE_IDS.tasks)),
      });
    };

  const messageBlockRenderers = Object.fromEntries(TASKS_MESSAGE_BLOCK_KINDS.map((kind) => [kind, makeBlockRenderer(kind)])) as Record<
    TasksMessageBlockKind,
    TasksMobileMessageBlockRenderer
  >;

  return {
    roomViewOverrides: [issuesBoardOverride],
    avatarDecorators: [liveWorkAvatarDecorator],
    messageDecorators: [threadUpdateDecorator, proposalCardsDecorator],
    messageBlockRenderers,
  };
}
