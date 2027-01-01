import { jsx as _jsx } from "react/jsx-runtime";
import { TASKS_MESSAGE_BLOCK_KINDS } from "../model.js";
import { TASKS_MOBILE_ROUTE_IDS, openTasksMobileRoute, resolveTasksMobileHost, } from "./host.js";
import { agentWork, summarizeRoomAgentWork } from "./liveWork/agentWork.js";
import { isIssuesChannel } from "./chat/issuesChannel.js";
import { renderTasksMobileMessageBlock } from "./chat/IssueBlocks.js";
import { ProposalCards } from "./chat/ProposalCards.js";
import { ThreadUpdateRow } from "./chat/ThreadUpdateRow.js";
import { isThreadUpdate } from "./chat/threadUpdates.js";
import { IssuesBoardView } from "./screens/IssuesBoardScreen.js";
/**
 * Builds the complete set of Mobile extension contributions for the Tasks extension:
 * - `roomViewOverrides`: `# issues` channel Chat / Board toggle and finish-line board body
 * - `avatarDecorators`: live-work status badge, ring indicator, and active-work popover sheet on Home rows
 * - `messageDecorators`: parent-chat `ThreadUpdateRow` and `ProposalCards` footers
 * - `messageBlockRenderers`: `issue_card`, `issue_list`, `issue_duplicate`, and `how_tasks_work`
 */
export function createTasksMobileContributions(options) {
    const issuesBoardOverride = {
        id: "tasks.issues_channel_board",
        defaultMode: "board",
        modes: [
            { id: "board", label: "Board", icon: "grid-outline" },
            { id: "chat", label: "Chat", icon: "chatbubbles-outline" },
        ],
        matches(context) {
            if (context.isThread || context.isNewThread)
                return false;
            return isIssuesChannel(context.room);
        },
        renderBody(context, mode) {
            if (mode !== "board")
                return null;
            const host = options.getHost();
            return (_jsx(IssuesBoardView, { host: host, roomId: context.roomId, spaceId: context.spaceId, topInset: context.topInset ?? 0, bottomInset: context.bottomInset ?? 0 }));
        },
        renderHeaderToggle(_context, mode, onChangeMode) {
            const host = options.getHost();
            return (_jsx(host.ui.Segmented, { options: [
                    { value: "board", label: "Board" },
                    { value: "chat", label: "Chat" },
                ], value: mode === "chat" ? "chat" : "board", onChange: onChangeMode, accessibilityLabel: "Issues channel view" }));
        },
    };
    const liveWorkAvatarDecorator = {
        id: "tasks.live_work_avatar",
        matches(context) {
            const host = options.getHost();
            const items = agentWork(host.state);
            return items.some((item) => item.room === context.roomId || item.threadRoom === context.roomId);
        },
        getBadge(context) {
            const host = options.getHost();
            const summary = summarizeRoomAgentWork(agentWork(host.state), context.roomId);
            if (!summary.label)
                return null;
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
            if (!summary.label)
                return null;
            return _jsx(host.ui.Chip, { label: summary.label, tone: summary.tone, onPress: context.onPress });
        },
        renderPopover(context) {
            if (!context.isOpen)
                return null;
            const rawHost = options.getHost();
            const host = resolveTasksMobileHost(rawHost);
            const items = agentWork(host.state).filter((item) => item.room === context.roomId || item.threadRoom === context.roomId);
            return (_jsx(host.ui.Sheet, { visible: true, title: "Active work", onClose: context.onClose ?? (() => undefined), children: _jsx(host.ui.View, { style: { gap: host.theme.spacing.xs }, children: items.length === 0 ? (_jsx(host.ui.Text, { tone: "secondary", children: "No active work in this room." })) : (items.map((item) => (_jsx(host.ui.ListRow, { icon: item.state === "waiting"
                            ? "alert-circle-outline"
                            : item.state === "finished"
                                ? "checkmark-circle"
                                : "play-circle-outline", title: item.title, subtitle: item.step ?? item.statusSummary ?? item.state, onPress: () => {
                            context.onClose?.();
                            if (item.threadRoom != null && host.onOpenThread) {
                                host.onOpenThread(item.threadRoom, { push: true });
                            }
                            else if (item.task != null) {
                                if (host.onOpenTask)
                                    host.onOpenTask(item.task, item.threadRoom);
                                else
                                    openTasksMobileRoute(host, TASKS_MOBILE_ROUTE_IDS.taskDetail, { id: item.task, threadRoom: item.threadRoom });
                            }
                        } }, item.id)))) }) }));
        },
    };
    const threadUpdateDecorator = {
        id: "tasks.thread_update_row",
        matches(context) {
            return Boolean(context.message && isThreadUpdate(context.message));
        },
        renderRow(context) {
            if (!context.message)
                return null;
            const host = options.getHost();
            return _jsx(ThreadUpdateRow, { host: host, message: context.message, onLink: context.onLink, onOpenThread: context.onOpenThread });
        },
    };
    const proposalCardsDecorator = {
        id: "tasks.proposal_cards_footer",
        matches(context) {
            return Boolean(context.roomId != null && context.message?.proposals && context.message.proposals.length > 0);
        },
        renderFooter(context) {
            if (context.roomId == null || !context.message?.proposals?.length)
                return null;
            const host = options.getHost();
            return _jsx(ProposalCards, { host: host, room: context.roomId, proposals: context.message.proposals, onOpenThread: context.onOpenThread });
        },
    };
    const makeBlockRenderer = (kind) => (payload, context) => {
        const host = options.getHost();
        const ui = context.ui ?? host.ui;
        return renderTasksMobileMessageBlock(kind, payload, {
            ui,
            messageId: context.messageId,
            onOpenIssue: context.onOpenIssue ??
                ((taskId, key, threadRoom) => {
                    if (threadRoom != null && host.onOpenIssue) {
                        host.onOpenIssue(threadRoom, key);
                    }
                    else if (host.onOpenTask) {
                        host.onOpenTask(taskId, threadRoom);
                    }
                    else {
                        openTasksMobileRoute(host, TASKS_MOBILE_ROUTE_IDS.taskDetail, { id: taskId, threadRoom });
                    }
                }),
            onPickIssueOption: context.onPickIssueOption ??
                ((taskId, threadRoom, choice) => {
                    const resolved = resolveTasksMobileHost(host);
                    resolved.api.tasks
                        .message(taskId, { text: choice }, threadRoom)
                        .then(() => host.refreshState?.())
                        .catch(() => undefined);
                }),
            onResolveDuplicate: context.onResolveDuplicate ??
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
    const messageBlockRenderers = Object.fromEntries(TASKS_MESSAGE_BLOCK_KINDS.map((kind) => [kind, makeBlockRenderer(kind)]));
    return {
        roomViewOverrides: [issuesBoardOverride],
        avatarDecorators: [liveWorkAvatarDecorator],
        messageDecorators: [threadUpdateDecorator, proposalCardsDecorator],
        messageBlockRenderers,
    };
}
