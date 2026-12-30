export { TASKS_PLUGIN_ID, createTasksManifest } from "./manifest.js";
export {
  createTasksClient,
  type GoalCompassItemView,
  type GoalCompassView,
  type IssueBoardItemView,
  type IssuesBoardView,
  type ProposalAction,
  type ProposalActionResponse,
  type TaskCreateRequest,
  type TaskItemView,
  type TaskListQuery,
  type TaskUpdateRequest,
  type TasksClient,
  type TasksSummaryView,
} from "./api.js";
export {
  TASKS_MESSAGE_BLOCK_KINDS,
  countOpenTasks,
  formatTaskStatusLabel,
  formatTasksSummaryBadge,
  getTaskStatusTone,
  isTasksMessageBlockKind,
  type TaskStatusTone,
  type TasksMessageBlockKind,
} from "./model.js";
export { createTasksSummaryStore, type TasksSummarySnapshot, type TasksSummaryStore, type TasksSummaryUpdater } from "./store.js";
export { TASKS_REFRESH_TOPICS, createTasksExtension, type TasksExtensionAdapters, type TasksExtensionSlotRegistration } from "./plugin.js";
export {
  TASKS_VIEW_ACTIONS,
  buildTasksOverviewView,
  createTasksDeclarativeViewProvider,
  type TasksDeclarativeViewProviderOptions,
  type TasksViewActionId,
  type TasksViewState,
} from "./view.js";
