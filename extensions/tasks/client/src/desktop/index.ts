// Existing summary card exports preserved with zero breaking changes.
export {
  TASKS_DESKTOP_BLOCK_KINDS,
  TasksSummaryCard,
  isTasksDesktopBlockKind,
  type TasksDesktopUiKit,
  type TasksSummaryCardProps,
} from "./TasksSummaryCard.js";

// Host bridge, provider, hooks, tokens, icons, and shared primitives.
export {
  TasksDesktopHostProvider,
  TasksDesktopIcon,
  applyLiveOverlayToIssue,
  createNoopTasksDesktopHost,
  useTasksDesktopHost,
  useTasksDomainApi,
  type ResolvedTasksDesktopHost,
  type TaskLauncherRequest,
  type TasksDesktopActions,
  type TasksDesktopCustomRenderers,
  type TasksDesktopHistoryEntry,
  type TasksDesktopHostBridge,
  type TasksDesktopHostProviderProps,
  type TasksDesktopIconName,
  type TasksDesktopIconProps,
  type TasksDesktopSpaceSummary,
  type TasksDesktopStateSnapshot,
  type TasksDesktopTaskThreadRef,
  type TasksDesktopThreadTarget,
} from "./host.js";

export { AvatarBadge, IssueEmblem, IssueStatusGlyph, ThreadStatusGlyph, WorkItemGlyph } from "./icons.js";

export {
  HOLD_DURATION_MS,
  UNDO_WINDOW_MS,
  DesktopBadge,
  DesktopButton,
  DesktopCard,
  DesktopEmptyState,
  DesktopModal,
  DesktopPageHeader,
  DesktopProgressBar,
  DesktopSegmentedControl,
  HoldToConfirmButton,
  MomentumSparkline,
  ProgressRing,
  UndoStrip,
  type DesktopButtonProps,
  type DesktopButtonVariant,
  type DesktopTone,
  type HoldToConfirmButtonProps,
  type MomentumSparklineProps,
  type ProgressRingProps,
  type UndoStripProps,
} from "./primitives.js";

export {
  TASKS_TOKENS,
  addDaysIso,
  avatarPaletteFor,
  deadlineLabel,
  deriveBranchTaskTitle,
  formatRelativeTime,
  formatShortDay,
  goalColorVar,
  nextMondayIso,
  todayIsoDay,
  upcomingDayLabel,
} from "./theme.js";

// Desktop vertical pages.
export { TasksPage, type TasksLens, type TasksOwnerTab, type TasksPageProps } from "./pages/TasksPage.js";
export { TaskDetailPage, type TaskDetailPageProps } from "./pages/TaskDetailPage.js";
export { IssuesBoardView, type IssuesBoardViewProps } from "./pages/IssuesBoardView.js";
export { IssueDetailPanel, type IssueDetailPanelProps } from "./pages/IssueDetailPanel.js";
export { OlderIssuesPanel, type OlderIssuesPanelProps } from "./pages/OlderIssuesPanel.js";
export { ProjectsPage, type ProjectsPageProps } from "./pages/ProjectsPage.js";
export { ProjectDetailPage, type ProjectDetailPageProps } from "./pages/ProjectDetailPage.js";
export { GoalsPage, type GoalsPageProps } from "./pages/GoalsPage.js";
export { GoalDetailPage, type GoalDetailPageProps } from "./pages/GoalDetailPage.js";
export { WeeklyReportPage, WeeklyTrendChart, type WeeklyReportPageProps, type WeeklyTrendChartProps } from "./pages/WeeklyReportPage.js";
export { NeedsYouPage, type NeedsYouPageProps } from "./pages/NeedsYouPage.js";
export { WorkingPage, type WorkingPageProps, type WorkingTab } from "./pages/WorkingPage.js";
export {
  NEW_TAB_CLEAN_SCORE,
  NEW_TAB_GROUP_LIMIT,
  NEW_TAB_RESULT_LIMIT,
  NewTabPage,
  buildNewTabShortcutGroups,
  matchNewTabScore,
  newTabTaskMood,
  searchNewTabTasks,
  type NewTabGroup,
  type NewTabPageProps,
  type NewTabTask,
} from "./pages/NewTabPage.js";
export { TaskSplitPane, WorkStrip, type TaskSplitPaneProps, type WorkStripItem, type WorkStripProps } from "./pages/WorkStrip.js";
export { SessionPage, type SessionPageProps } from "./pages/SessionPage.js";

// Chat surfaces, message blocks, rings/decorators, and task launcher.
export {
  findMatchedIssue,
  hasUpdateAttachments,
  inferTriggerFromVerb,
  isFoldableFinishedUpdate,
  isLatestAskInTimeline,
  isThreadUpdate,
  latestAskIdByThread,
  parseLegacyRollupText,
  threadRefOf,
  threadUpdateTrigger,
  type LatestAskMap,
  type ParsedLegacyRollup,
} from "./chat/threadUpdateDetect.js";

export {
  resolveThreadUpdate,
  type ResolveThreadUpdateInput,
  type ThreadUpdateAttachment,
  type ThreadUpdateKind,
  type ThreadUpdateModel,
  type ThreadUpdateOption,
} from "./chat/threadUpdates.js";

export { ThreadUpdateFold, ThreadUpdateRow, type ThreadUpdateFoldProps, type ThreadUpdateRowProps } from "./chat/ThreadUpdateRow.js";
export { BranchTaskDialog, type BranchTaskDialogProps } from "./chat/BranchTaskDialog.js";
export { ProposalCards, type ProposalCardsProps } from "./chat/ProposalCards.js";
export { LivePlanDock, type LivePlanDockProps } from "./chat/LivePlanDock.js";
export {
  HowTasksWorkBlockView,
  IssueCardBlockView,
  IssueDuplicateBlockView,
  IssueListBlockView,
  createTasksMessageBlockRenderers,
  type HowTasksWorkBlockViewProps,
  type IssueCardBlockViewProps,
  type IssueDuplicateBlockViewProps,
  type IssueListBlockViewProps,
  type TasksMessageBlockRenderContext,
  type TasksMessageBlockRendererFn,
} from "./chat/IssueBlocks.js";
export {
  RING_STATE_ORDER,
  RING_STATE_WORDS,
  buildTeammateRings,
  formatRingCounts,
  isIssueLiveRunning,
  nextTeammateNeedingYou,
  resolveIssueAgentId,
  ringArcPaths,
  ringIssueStateOf,
  ringLiveContextOf,
  type RingArcPath,
  type RingIssue,
  type RingIssueState,
  type RingLiveContext,
  type RingOption,
  type TeammateRingSummary,
} from "./chat/ringsModel.js";
export {
  DesktopGroupAvatar,
  TeammateFaceRing,
  TeammateIssuesPopover,
  type DesktopGroupFace,
  type TeammateFaceRingProps,
  type TeammateIssuesPopoverProps,
} from "./chat/TeammateFaceRing.js";
export { TaskLauncherModal, type TaskLauncherModalProps } from "./chat/TaskLauncherModal.js";

// Contributions & route constants.
export {
  TASKS_DESKTOP_ROUTES,
  TASKS_DESKTOP_ROUTE_IDS,
  createTasksDesktopContributions,
  isIssuesTrackerRoom,
  type TasksAvatarDecoratorBadge,
  type TasksAvatarDecoratorContext,
  type TasksAvatarDecoratorContribution,
  type TasksDesktopContributions,
  type TasksDesktopRouteId,
  type TasksMessageDecoratorContext,
  type TasksMessageDecoratorContribution,
  type TasksRoomViewOverrideContext,
  type TasksRoomViewOverrideContribution,
} from "./contributions.js";
