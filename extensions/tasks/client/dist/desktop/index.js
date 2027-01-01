// Existing summary card exports preserved with zero breaking changes.
export { TASKS_DESKTOP_BLOCK_KINDS, TasksSummaryCard, isTasksDesktopBlockKind, } from "./TasksSummaryCard.js";
// Host bridge, provider, hooks, tokens, icons, and shared primitives.
export { TasksDesktopHostProvider, TasksDesktopIcon, applyLiveOverlayToIssue, createNoopTasksDesktopHost, useTasksDesktopHost, useTasksDomainApi, } from "./host.js";
export { AvatarBadge, IssueEmblem, IssueStatusGlyph, ThreadStatusGlyph, WorkItemGlyph } from "./icons.js";
export { HOLD_DURATION_MS, UNDO_WINDOW_MS, DesktopBadge, DesktopButton, DesktopCard, DesktopEmptyState, DesktopModal, DesktopPageHeader, DesktopProgressBar, DesktopSegmentedControl, HoldToConfirmButton, MomentumSparkline, ProgressRing, UndoStrip, } from "./primitives.js";
export { TASKS_TOKENS, addDaysIso, avatarPaletteFor, deadlineLabel, deriveBranchTaskTitle, formatRelativeTime, formatShortDay, goalColorVar, nextMondayIso, todayIsoDay, upcomingDayLabel, } from "./theme.js";
// Desktop vertical pages.
export { TasksPage } from "./pages/TasksPage.js";
export { TaskDetailPage } from "./pages/TaskDetailPage.js";
export { IssuesBoardView } from "./pages/IssuesBoardView.js";
export { IssueDetailPanel } from "./pages/IssueDetailPanel.js";
export { OlderIssuesPanel } from "./pages/OlderIssuesPanel.js";
export { ProjectsPage } from "./pages/ProjectsPage.js";
export { ProjectDetailPage } from "./pages/ProjectDetailPage.js";
export { GoalsPage } from "./pages/GoalsPage.js";
export { GoalDetailPage } from "./pages/GoalDetailPage.js";
export { WeeklyReportPage, WeeklyTrendChart } from "./pages/WeeklyReportPage.js";
export { NeedsYouPage } from "./pages/NeedsYouPage.js";
export { WorkingPage } from "./pages/WorkingPage.js";
export { NEW_TAB_CLEAN_SCORE, NEW_TAB_GROUP_LIMIT, NEW_TAB_RESULT_LIMIT, NewTabPage, buildNewTabShortcutGroups, matchNewTabScore, newTabTaskMood, searchNewTabTasks, } from "./pages/NewTabPage.js";
export { TaskSplitPane, WorkStrip } from "./pages/WorkStrip.js";
export { SessionPage } from "./pages/SessionPage.js";
// Chat surfaces, message blocks, rings/decorators, and task launcher.
export { findMatchedIssue, hasUpdateAttachments, inferTriggerFromVerb, isFoldableFinishedUpdate, isLatestAskInTimeline, isThreadUpdate, latestAskIdByThread, parseLegacyRollupText, threadRefOf, threadUpdateTrigger, } from "./chat/threadUpdateDetect.js";
export { resolveThreadUpdate, } from "./chat/threadUpdates.js";
export { ThreadUpdateFold, ThreadUpdateRow } from "./chat/ThreadUpdateRow.js";
export { BranchTaskDialog } from "./chat/BranchTaskDialog.js";
export { ProposalCards } from "./chat/ProposalCards.js";
export { LivePlanDock } from "./chat/LivePlanDock.js";
export { HowTasksWorkBlockView, IssueCardBlockView, IssueDuplicateBlockView, IssueListBlockView, createTasksMessageBlockRenderers, } from "./chat/IssueBlocks.js";
export { RING_STATE_ORDER, RING_STATE_WORDS, buildTeammateRings, formatRingCounts, isIssueLiveRunning, nextTeammateNeedingYou, resolveIssueAgentId, ringArcPaths, ringIssueStateOf, ringLiveContextOf, } from "./chat/ringsModel.js";
export { DesktopGroupAvatar, TeammateFaceRing, TeammateIssuesPopover, } from "./chat/TeammateFaceRing.js";
export { TaskLauncherModal } from "./chat/TaskLauncherModal.js";
// Contributions & route constants.
export { TASKS_DESKTOP_ROUTES, TASKS_DESKTOP_ROUTE_IDS, createTasksDesktopContributions, isIssuesTrackerRoom, } from "./contributions.js";
