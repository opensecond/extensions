import { createContext, useContext, useMemo, useSyncExternalStore, type ReactNode } from "react";
import type {
  AgentRow,
  Approval,
  AreaTree,
  BranchTaskReply,
  Execution,
  Goal,
  Issue,
  JobsPage,
  Project,
  Report,
  RoomRow,
  RunnerSession,
  SettingsRequest,
  TaskLiveEvent,
  TaskView,
  ThreadSummary,
  Todo,
  WorkRow,
} from "@opensecond/api-types";
import { createNoopHostUi, type HostHttpClient, type HostUiBridge } from "@opensecond/client-kernel";
import { createTasksDomainApi, type TasksDomainApi, type TasksHttpClient } from "../api.js";

export { TasksDesktopIcon, type TasksDesktopIconName, type TasksDesktopIconProps } from "./icons.js";

/** Lightweight task thread link entry mirrored from workspace state. */
export interface TasksDesktopTaskThreadRef {
  readonly task: number;
  readonly room: number;
}

/** Lightweight space descriptor injected by the Desktop host shell. */
export interface TasksDesktopSpaceSummary {
  readonly id: number;
  readonly name: string;
}

/** Lightweight navigation history entry used by NewTabPage recent shortcuts. */
export interface TasksDesktopHistoryEntry {
  readonly kind: string;
  readonly taskId?: number;
  readonly roomId?: number;
}

/** Task launcher payload for creating a task or starting a device run. */
export type TaskLauncherRequest =
  | { readonly mode: "create"; readonly owner?: "owner" | "assistant"; readonly defaultTitle?: string; readonly roomId?: number }
  | { readonly mode: "run"; readonly taskId?: number; readonly title?: string; readonly roomId?: number };

/** Thread/task navigation target accepted by [`TasksDesktopActions.openThread`]. */
export type TasksDesktopThreadTarget =
  | { readonly kind: "task"; readonly taskId: number; readonly roomId?: number; readonly expanded?: boolean }
  | { readonly kind: "threadRoom"; readonly threadRoomId: number; readonly hostRoomId?: number; readonly expanded?: boolean }
  | { readonly kind: "session"; readonly sessionId: string; readonly roomId?: number; readonly expanded?: boolean };

/** Host state snapshot consumed by all Tasks Desktop views and chat decorators. */
export interface TasksDesktopStateSnapshot {
  readonly rooms?: readonly RoomRow[];
  readonly agents?: readonly AgentRow[];
  readonly issues?: readonly Issue[];
  readonly projects?: readonly Project[];
  readonly areas?: readonly AreaTree[];
  readonly goals?: readonly Goal[];
  readonly todos?: readonly Todo[];
  readonly approvals?: readonly Approval[];
  readonly executions?: readonly Execution[];
  readonly working?: readonly WorkRow[];
  readonly sessions?: readonly RunnerSession[];
  readonly taskThreads?: readonly TasksDesktopTaskThreadRef[];
  readonly taskViews?: readonly TaskView[];
  readonly report?: Report | null;
  readonly emberName?: string | null;
  readonly spaces?: readonly TasksDesktopSpaceSummary[];
  readonly activeSpaceId?: number | null;
  readonly activeRoomId?: number | null;
  readonly history?: readonly TasksDesktopHistoryEntry[];
  readonly pluginState?: Readonly<Record<string, unknown>>;
  readonly taskLiveById?: Readonly<Record<number, TaskLiveEvent>>;
  readonly goalsVersion?: number;
  readonly connectionMode?: "live" | "preview" | "offline";
  readonly isMac?: boolean;
}

/** Core shell actions injected into Tasks Desktop views by the host shell. */
export interface TasksDesktopActions {
  readonly navigate: (routeId: string, params?: Readonly<Record<string, unknown>>) => void;
  readonly openRoom: (roomId: number) => void;
  readonly openThread?: (target: TasksDesktopThreadTarget) => void;
  readonly openApproval?: (approvalId: number | string) => void;
  readonly openSettings?: (target?: { readonly pane?: string; readonly section?: string; readonly pluginId?: string }) => void;
  readonly refreshState?: (roomId?: number) => Promise<void>;
  readonly openTaskLauncher?: (launcher: TaskLauncherRequest | null) => void;
  readonly sendMessage?: (roomId: number, text: string) => Promise<unknown>;
  readonly openExternal?: (url: string) => void;
  readonly openFileViewer?: (file: { readonly name: string; readonly url: string; readonly kind?: string }) => void;
  readonly openReport?: (title: string, url: string) => void;
  readonly openQuickNote?: () => void;
  readonly applySettings?: (change: SettingsRequest) => Promise<unknown>;
  readonly decideApproval?: (id: number | string, decision: "approve" | "reject" | "deny", note?: string) => Promise<unknown>;
  readonly listJobs?: (options?: { readonly fresh?: boolean }) => Promise<JobsPage>;
  readonly stopJob?: (id: string) => Promise<unknown>;
  readonly clearJob?: (id: string) => Promise<unknown>;
  readonly listThreads?: (query?: {
    readonly spaceId?: number;
    readonly includeArchived?: boolean;
    readonly limit?: number;
  }) => Promise<{ threads: ThreadSummary[] }>;
  readonly createThread?: (request: {
    readonly channelId: number;
    readonly parentThreadId?: number;
    readonly title: string;
  }) => Promise<unknown>;
  readonly sendThreadMessage?: (threadId: number, body: { readonly text: string }) => Promise<unknown>;
  readonly branchMessage?: (
    messageId: number,
    body: { readonly title: string; readonly brief?: string; readonly start?: boolean },
  ) => Promise<BranchTaskReply>;
  readonly startSession?: (request: {
    readonly taskId?: number;
    readonly title?: string;
    readonly prompt?: string;
    readonly machine?: string;
  }) => Promise<{ readonly sessionId?: string }>;
  readonly patchLocalState?: (updater: (prev: TasksDesktopStateSnapshot) => Partial<TasksDesktopStateSnapshot>) => void;
}

/** Optional host-injected rich renderers (e.g. markdown prose, scheduled tab, embedded thread pane). */
export interface TasksDesktopCustomRenderers {
  readonly renderMarkdown?: (source: string) => ReactNode;
  readonly renderScheduledTab?: () => ReactNode;
  readonly renderThreadPane?: (props: {
    readonly roomId: number;
    readonly taskId: number;
    readonly onClose: () => void;
    readonly onExpand: () => void;
  }) => ReactNode;
}

/** Unified Desktop host bridge injected via [`TasksDesktopHostProvider`] or component props. */
export interface TasksDesktopHostBridge {
  readonly http?: TasksHttpClient | HostHttpClient | null;
  readonly domainApi?: TasksDomainApi | null;
  readonly ui?: HostUiBridge;
  readonly state: TasksDesktopStateSnapshot;
  readonly actions: TasksDesktopActions;
  /** Optional external subscription for live host state updates without re-creating the bridge object. */
  readonly subscribeState?: (listener: () => void) => () => void;
  /** Optional synchronous getter paired with `subscribeState`. */
  readonly getState?: () => TasksDesktopStateSnapshot;
  readonly customRenderers?: TasksDesktopCustomRenderers;
}

/** Resolved host context returned by [`useTasksDesktopHost`]. */
export interface ResolvedTasksDesktopHost {
  readonly bridge: TasksDesktopHostBridge;
  readonly http: TasksHttpClient | null;
  readonly api: TasksDomainApi | null;
  readonly ui: HostUiBridge;
  readonly state: TasksDesktopStateSnapshot;
  readonly actions: TasksDesktopActions;
  readonly isPreview: boolean;
  readonly customRenderers?: TasksDesktopCustomRenderers;
}

const NOOP_UI = createNoopHostUi();

/** Creates a safe, no-op [`TasksDesktopHostBridge`] suitable for tests, storybooks, and preview shells. */
export function createNoopTasksDesktopHost(overrides?: Partial<TasksDesktopHostBridge>): TasksDesktopHostBridge {
  return {
    http: overrides?.http ?? null,
    domainApi: overrides?.domainApi ?? null,
    ui: overrides?.ui ?? NOOP_UI,
    state: {
      connectionMode: "preview",
      ...overrides?.state,
    },
    actions: {
      navigate: () => undefined,
      openRoom: () => undefined,
      refreshState: () => Promise.resolve(),
      ...overrides?.actions,
    },
    ...(overrides?.subscribeState ? { subscribeState: overrides.subscribeState } : {}),
    ...(overrides?.getState ? { getState: overrides.getState } : {}),
    ...(overrides?.customRenderers ? { customRenderers: overrides.customRenderers } : {}),
  };
}

const DEFAULT_HOST_BRIDGE = createNoopTasksDesktopHost();

const TasksDesktopHostContext = createContext<TasksDesktopHostBridge>(DEFAULT_HOST_BRIDGE);

export interface TasksDesktopHostProviderProps {
  readonly bridge: TasksDesktopHostBridge;
  readonly children?: ReactNode;
}

/** Provides a [`TasksDesktopHostBridge`] to all descendant Tasks Desktop pages and chat decorators. */
export function TasksDesktopHostProvider({ bridge, children }: TasksDesktopHostProviderProps) {
  return <TasksDesktopHostContext.Provider value={bridge}>{children}</TasksDesktopHostContext.Provider>;
}

const NOOP_SUBSCRIBE = () => () => undefined;

/** Reads the active Desktop host bridge, live state snapshot, domain API client, and UI bridge. */
export function useTasksDesktopHost(overrideBridge?: TasksDesktopHostBridge | null): ResolvedTasksDesktopHost {
  const ctxBridge = useContext(TasksDesktopHostContext);
  const bridge = overrideBridge ?? ctxBridge;

  const subscribe = bridge.subscribeState ?? NOOP_SUBSCRIBE;
  const getSnapshot = bridge.getState ?? (() => bridge.state);
  const state = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  const http = bridge.http ?? null;
  const api = useMemo(() => {
    if (bridge.domainApi) return bridge.domainApi;
    if (!http) return null;
    return createTasksDomainApi(http);
  }, [bridge.domainApi, http]);

  const ui = bridge.ui ?? NOOP_UI;
  const isPreview = state.connectionMode === "preview" || !api;

  return useMemo(
    () => ({
      bridge,
      http,
      api,
      ui,
      state,
      actions: bridge.actions,
      isPreview,
      ...(bridge.customRenderers ? { customRenderers: bridge.customRenderers } : {}),
    }),
    [api, bridge, http, isPreview, state, ui],
  );
}

/** Convenience hook returning the active [`TasksDomainApi`] client (or `null` when offline/preview). */
export function useTasksDomainApi(overrideBridge?: TasksDesktopHostBridge | null): TasksDomainApi | null {
  return useTasksDesktopHost(overrideBridge).api;
}

/** Helper applying a task live overlay event onto an `Issue` snapshot without mutating the original. */
export function applyLiveOverlayToIssue(issue: Issue, liveEvent: TaskLiveEvent | undefined): Issue {
  if (!liveEvent) return issue;
  return {
    ...issue,
    status: liveEvent.status ?? issue.status,
    live: {
      ...(issue.live ?? {}),
      state: liveEvent.state ?? issue.live?.state,
      doing: liveEvent.doing ?? issue.live?.doing,
      statusSummary: liveEvent.statusSummary ?? issue.live?.statusSummary,
      threadState: liveEvent.threadState ?? issue.live?.threadState,
      threadGroup: liveEvent.threadGroup ?? issue.live?.threadGroup,
      idle: liveEvent.idle ?? issue.live?.idle,
    },
  };
}
