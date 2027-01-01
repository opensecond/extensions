import type { ReactNode } from "react";
import type { ChatMsg, RoomRow } from "@opensecond/api-types";
import type { ClientRouteDecl } from "@opensecond/client-kernel";
import type { TasksDesktopHostBridge } from "./host.js";
import { createTasksMessageBlockRenderers, type TasksMessageBlockRendererFn } from "./chat/IssueBlocks.js";
import { ProposalCards } from "./chat/ProposalCards.js";
import { TeammateFaceRing, TeammateIssuesPopover } from "./chat/TeammateFaceRing.js";
import { ThreadUpdateRow } from "./chat/ThreadUpdateRow.js";
import { buildTeammateRings } from "./chat/ringsModel.js";
import { isThreadUpdate } from "./chat/threadUpdateDetect.js";
import { IssuesBoardView } from "./pages/IssuesBoardView.js";

/** Canonical route identifiers for all Desktop surfaces owned by the Tasks extension. */
export const TASKS_DESKTOP_ROUTE_IDS = {
  tasks: "tasks.list",
  taskDetail: "tasks.detail",
  issues: "tasks.issues",
  issueDetail: "tasks.issue-detail",
  projects: "tasks.projects",
  projectDetail: "tasks.project-detail",
  goals: "tasks.goals",
  goalDetail: "tasks.goal-detail",
  weekly: "tasks.weekly",
  needsYou: "tasks.needs-you",
  working: "tasks.working",
  newTab: "tasks.new-tab",
  session: "tasks.session",
} as const;

export type TasksDesktopRouteId = (typeof TASKS_DESKTOP_ROUTE_IDS)[keyof typeof TASKS_DESKTOP_ROUTE_IDS];

/** Manifest route and deep-link alias declarations for all Tasks Desktop screens. */
export const TASKS_DESKTOP_ROUTES: readonly (ClientRouteDecl & { readonly aliases: readonly string[] })[] = [
  { routeId: TASKS_DESKTOP_ROUTE_IDS.tasks, title: "Tasks", presentation: "screen", aliases: ["tasks", "tasks/:view"] },
  { routeId: TASKS_DESKTOP_ROUTE_IDS.taskDetail, title: "Task", presentation: "screen", aliases: ["task/:taskId", "tasks/item/:taskId"] },
  { routeId: TASKS_DESKTOP_ROUTE_IDS.issues, title: "Issues", presentation: "screen", aliases: ["issues", "issues/board"] },
  {
    routeId: TASKS_DESKTOP_ROUTE_IDS.issueDetail,
    title: "Issue",
    presentation: "screen",
    aliases: ["issues/:threadId"],
  },
  { routeId: TASKS_DESKTOP_ROUTE_IDS.projects, title: "Projects", presentation: "screen", aliases: ["projects"] },
  {
    routeId: TASKS_DESKTOP_ROUTE_IDS.projectDetail,
    title: "Project",
    presentation: "screen",
    aliases: ["project/:projectId", "projects/:projectId"],
  },
  { routeId: TASKS_DESKTOP_ROUTE_IDS.goals, title: "Goals", presentation: "screen", aliases: ["goals", "goals/compass"] },
  { routeId: TASKS_DESKTOP_ROUTE_IDS.goalDetail, title: "Goal", presentation: "screen", aliases: ["goal/:goalId", "goals/:goalId"] },
  { routeId: TASKS_DESKTOP_ROUTE_IDS.weekly, title: "Weekly Review", presentation: "screen", aliases: ["weekly", "review"] },
  { routeId: TASKS_DESKTOP_ROUTE_IDS.needsYou, title: "Needs You", presentation: "screen", aliases: ["needs-you", "needs"] },
  { routeId: TASKS_DESKTOP_ROUTE_IDS.working, title: "Working", presentation: "screen", aliases: ["working", "activity"] },
  { routeId: TASKS_DESKTOP_ROUTE_IDS.newTab, title: "New Tab", presentation: "screen", aliases: ["new-tab/:roomId"] },
  { routeId: TASKS_DESKTOP_ROUTE_IDS.session, title: "Session", presentation: "screen", aliases: ["session/:sessionId"] },
];

/** Room view override context structurally compatible with the Desktop contribution socket. */
export interface TasksRoomViewOverrideContext {
  readonly roomId: number;
  readonly room?: RoomRow;
}

/** Avatar decorator context structurally compatible with the Desktop contribution socket. */
export interface TasksAvatarDecoratorContext {
  readonly roomId: number;
  readonly room: RoomRow;
  readonly agentId?: string;
  readonly label: string;
  readonly surface: "sidebar" | "collapsed_rail";
}

/** Message decorator context structurally compatible with the Desktop contribution socket. */
export interface TasksMessageDecoratorContext {
  readonly message: ChatMsg;
  readonly roomId?: number;
  readonly isPinned: boolean;
  readonly isHighlighted: boolean;
  readonly authorLabel: string;
  readonly isDirectDm: boolean;
}

/** Structural contribution type matching `RoomViewOverrideContribution`. */
export interface TasksRoomViewOverrideContribution {
  readonly id: string;
  readonly defaultMode?: string;
  readonly modes?: readonly { readonly id: string; readonly label: string; readonly icon?: string }[];
  matches(context: TasksRoomViewOverrideContext): boolean;
  renderBody(context: TasksRoomViewOverrideContext, mode: string): ReactNode;
  renderHeaderToggle?(context: TasksRoomViewOverrideContext, mode: string, onChangeMode: (nextMode: string) => void): ReactNode;
}

/** Structural badge shape matching `AvatarDecoratorBadge`. */
export interface TasksAvatarDecoratorBadge {
  readonly count?: number;
  readonly label?: string;
  readonly tone?: "neutral" | "accent" | "success" | "warn" | "danger";
  readonly active?: boolean;
}

/** Structural contribution type matching `AvatarDecoratorContribution`. */
export interface TasksAvatarDecoratorContribution {
  readonly id: string;
  matches(context: TasksAvatarDecoratorContext): boolean;
  getBadge?(context: TasksAvatarDecoratorContext): TasksAvatarDecoratorBadge | null;
  renderRing?(context: TasksAvatarDecoratorContext): ReactNode;
  renderPopover?(context: TasksAvatarDecoratorContext): ReactNode;
}

/** Structural contribution type matching `MessageDecoratorContribution`. */
export interface TasksMessageDecoratorContribution {
  readonly id: string;
  matches(context: TasksMessageDecoratorContext): boolean;
  renderFooter?(context: TasksMessageDecoratorContext): ReactNode;
  renderRow?(context: TasksMessageDecoratorContext): ReactNode;
}

/** Bundle of ready-to-register Tasks Desktop contributions for the host plugin kernel. */
export interface TasksDesktopContributions {
  readonly routeIds: typeof TASKS_DESKTOP_ROUTE_IDS;
  readonly routes: typeof TASKS_DESKTOP_ROUTES;
  readonly roomViewOverrides: readonly TasksRoomViewOverrideContribution[];
  readonly avatarDecorators: readonly TasksAvatarDecoratorContribution[];
  readonly messageDecorators: readonly TasksMessageDecoratorContribution[];
  readonly messageBlockRenderers: Readonly<
    Record<"issue_card" | "issue_list" | "issue_duplicate" | "how_tasks_work", TasksMessageBlockRendererFn>
  >;
}

/** Returns `true` when `room` is a Space's `# issues` tracker channel. */
export function isIssuesTrackerRoom(room: RoomRow | undefined): boolean {
  if (!room) return false;
  const normalized = (room.name ?? "").trim().toLowerCase().replace(/^#\s*/, "");
  return normalized === "issues";
}

/**
 * Creates the complete set of Desktop host contributions owned by the Tasks extension:
 * - `roomViewOverrides`: `# issues` channel Board/Chat override
 * - `avatarDecorators`: teammate issue status ring, badge, and interactive issues popover
 * - `messageDecorators`: compact `ThreadUpdateRow` and inline `ProposalCards` footer
 * - `messageBlockRenderers`: `issue_card`, `issue_list`, `issue_duplicate`, `how_tasks_work`
 */
export function createTasksDesktopContributions(
  hostOrGetter: TasksDesktopHostBridge | (() => TasksDesktopHostBridge),
): TasksDesktopContributions {
  const getHost = typeof hostOrGetter === "function" ? hostOrGetter : () => hostOrGetter;

  const issuesRoomOverride: TasksRoomViewOverrideContribution = {
    id: "tasks.issues-board",
    defaultMode: "chat",
    modes: [
      { id: "chat", label: "Chat", icon: "message" },
      { id: "board", label: "Board", icon: "columns" },
    ],
    matches: (ctx) => isIssuesTrackerRoom(ctx.room),
    renderBody: (ctx, mode) => {
      if (mode !== "board") return null;
      const host = getHost();
      return (
        <IssuesBoardView roomId={ctx.roomId} spaceId={ctx.room?.space ?? host.state.activeSpaceId ?? null} showHeader={false} host={host} />
      );
    },
  };

  const teammateRingsDecorator: TasksAvatarDecoratorContribution = {
    id: "tasks.teammate-rings",
    matches: (ctx) => Boolean(ctx.agentId || ctx.room.kind === "direct"),
    getBadge: (ctx) => {
      const host = getHost();
      const state = host.getState ? host.getState() : host.state;
      const rings = buildTeammateRings(state, state.activeSpaceId ?? null);
      const agentId = ctx.agentId ?? (ctx.roomId === 1 ? "main" : undefined);
      if (!agentId) return null;
      const ring = rings.get(agentId);
      if (!ring || ring.issues.length === 0) return null;
      if (ring.needsCount > 0) {
        return { count: ring.needsCount, label: `${ring.needsCount} needs you`, tone: "warn", active: true };
      }
      if (ring.movingCount > 0) {
        return { count: ring.movingCount, label: `${ring.movingCount} working`, tone: "success", active: true };
      }
      return { count: ring.issues.length, label: ring.countsText, tone: "neutral", active: false };
    },
    renderRing: (ctx) => {
      const host = getHost();
      const state = host.getState ? host.getState() : host.state;
      const rings = buildTeammateRings(state, state.activeSpaceId ?? null);
      const agentId = ctx.agentId ?? (ctx.roomId === 1 ? "main" : undefined);
      if (!agentId) return null;
      const ring = rings.get(agentId);
      if (!ring) return null;
      return (
        <TeammateFaceRing
          name={ctx.label || ring.name}
          agentId={agentId}
          ring={ring}
          size={ctx.surface === "collapsed_rail" ? "sm" : "md"}
          interactive={false}
        />
      );
    },
    renderPopover: (ctx) => {
      const host = getHost();
      const state = host.getState ? host.getState() : host.state;
      const rings = buildTeammateRings(state, state.activeSpaceId ?? null);
      const agentId = ctx.agentId ?? (ctx.roomId === 1 ? "main" : undefined);
      if (!agentId || !rings.has(agentId)) return null;
      return <TeammateIssuesPopover agentId={agentId} orderedAgentIds={[...rings.keys()]} rings={rings} host={host} />;
    },
  };

  const threadUpdateDecorator: TasksMessageDecoratorContribution = {
    id: "tasks.thread-update-row",
    matches: (ctx) => isThreadUpdate(ctx.message),
    renderRow: (ctx) => (
      <ThreadUpdateRow
        message={ctx.message}
        roomId={ctx.roomId}
        isDirectDm={ctx.isDirectDm}
        isHighlighted={ctx.isHighlighted}
        host={getHost()}
      />
    ),
  };

  const proposalCardsDecorator: TasksMessageDecoratorContribution = {
    id: "tasks.proposal-cards",
    matches: (ctx) => Boolean(ctx.message.proposals && ctx.message.proposals.length > 0),
    renderFooter: (ctx) => <ProposalCards message={ctx.message} roomId={ctx.roomId ?? 1} host={getHost()} />,
  };

  return {
    routeIds: TASKS_DESKTOP_ROUTE_IDS,
    routes: TASKS_DESKTOP_ROUTES,
    roomViewOverrides: [issuesRoomOverride],
    avatarDecorators: [teammateRingsDecorator],
    messageDecorators: [threadUpdateDecorator, proposalCardsDecorator],
    messageBlockRenderers: createTasksMessageBlockRenderers(getHost),
  };
}
