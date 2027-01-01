import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { resolveTasksMobileTheme, useOptionalTasksMobileHost } from "../host.js";
function statusMeta(status, isRunning, theme) {
    if (status === "waiting")
        return { dot: theme.warm.ringNeeds, label: "needs you", text: theme.warm.waitingInk };
    if (status === "working" && isRunning === true) {
        return { dot: theme.warm.ringMoving, label: "working", text: theme.colors.textSecondary };
    }
    if (status === "working") {
        return { dot: theme.warm.ringUpNext, label: "paused", text: theme.colors.textSecondary };
    }
    if (status === "done")
        return { dot: theme.colors.textTertiary, label: "done", text: theme.colors.textTertiary };
    if (status === "canceled")
        return { dot: theme.colors.textTertiary, label: "archived", text: theme.colors.textTertiary };
    return { dot: theme.warm.ringUpNext, label: "up next", text: theme.colors.textSecondary };
}
/** Inline `issue_card` message block rendered inside `# issues` and source chats. */
export function IssueCardBlockView({ ui: uiProp, block, onOpen, onPickOption }) {
    const host = useOptionalTasksMobileHost();
    const ui = uiProp ?? host?.ui;
    if (!ui)
        return null;
    const theme = resolveTasksMobileTheme(ui.theme);
    const meta = statusMeta(block.status, block.isRunning, theme);
    const options = block.status === "waiting" && block.decision?.options?.length ? block.decision.options : block.status === "waiting" ? ["Done"] : [];
    const recommended = block.decision?.recommend ?? 0;
    return (_jsxs(ui.View, { testID: `issue-card-${block.taskId}`, style: {
            borderWidth: 1,
            borderRadius: 20,
            paddingHorizontal: 16,
            paddingVertical: 14,
            gap: 4,
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.borderDefault,
        }, children: [_jsxs(ui.Pressable, { onPress: onOpen ? () => onOpen(block.taskId, block.key, block.threadRoom ?? null) : undefined, accessibilityRole: onOpen ? "button" : undefined, accessibilityLabel: `${block.key}, ${meta.label}, ${block.title}`, style: ({ pressed }) => (pressed && onOpen ? { opacity: 0.72 } : undefined), children: [_jsxs(ui.View, { style: { flexDirection: "row", alignItems: "center", gap: 7 }, children: [_jsx(ui.View, { style: { width: 9, height: 9, borderRadius: 5, backgroundColor: meta.dot } }), _jsx(ui.Text, { numberOfLines: 1, style: { flex: 1, fontSize: 13, lineHeight: 17, fontWeight: "600", color: meta.text }, children: `${block.key}, ${meta.label}` }), ui.TeammateAvatar ? (_jsx(ui.TeammateAvatar, { name: block.agentName ?? "Main", role: block.assigneeAgentId ?? "lead", size: 28 })) : block.agentName ? (_jsx(ui.StageTag, { word: block.agentName })) : null] }), _jsx(ui.Text, { style: { fontSize: 17, lineHeight: 22, fontWeight: "600", marginTop: 2, color: theme.colors.text }, children: block.title }), block.decision?.question?.trim() || block.body?.trim() ? (_jsx(ui.Text, { style: { fontSize: 15, lineHeight: 21, marginTop: 2, color: theme.colors.textSecondary }, children: block.status === "waiting" && block.decision?.question?.trim() ? block.decision.question.trim() : block.body?.trim() })) : null] }), options.length > 0 && onPickOption ? (_jsx(ui.View, { style: { flexDirection: "row", gap: 8, marginTop: 12 }, children: options.map((opt, idx) => {
                    const primary = idx === recommended;
                    return (_jsx(ui.Pressable, { testID: `issue-card-opt-${block.taskId}-${idx}`, onPress: () => onPickOption(block.taskId, block.threadRoom ?? null, opt), accessibilityRole: "button", accessibilityLabel: opt, style: ({ pressed }) => ({
                            flex: 1,
                            height: 44,
                            borderRadius: theme.radius.pill,
                            borderWidth: 1,
                            alignItems: "center",
                            justifyContent: "center",
                            paddingHorizontal: 14,
                            backgroundColor: primary ? (pressed ? theme.warm.sunPressed : theme.warm.sun) : theme.colors.surfaceL2,
                            borderColor: primary ? "transparent" : theme.colors.borderDefault,
                        }), children: _jsx(ui.Text, { numberOfLines: 1, style: { fontSize: 15, lineHeight: 19, fontWeight: "600", color: primary ? theme.warm.sunInk : theme.colors.text }, children: opt }) }, opt));
                }) })) : null] }));
}
/** Inline `issue_list` message block rendered in `# issues`. */
export function IssueListBlockView({ ui: uiProp, block, onOpen }) {
    const host = useOptionalTasksMobileHost();
    const ui = uiProp ?? host?.ui;
    if (!ui)
        return null;
    const theme = resolveTasksMobileTheme(ui.theme);
    return (_jsxs(ui.View, { testID: "issue-list-block", style: {
            borderWidth: 1,
            borderRadius: 20,
            paddingHorizontal: 16,
            paddingVertical: 14,
            gap: 4,
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.borderDefault,
        }, children: [block.title?.trim() ? (_jsx(ui.Text, { variant: "footnote", tone: "secondary", style: { fontWeight: "600", marginBottom: 4 }, children: block.title.trim() })) : null, block.items.map((item, idx) => {
                const meta = statusMeta(item.status, item.isRunning, theme);
                return (_jsxs(ui.Pressable, { testID: `issue-list-item-${item.taskId}`, onPress: onOpen ? () => onOpen(item.taskId, item.key, item.threadRoom ?? null) : undefined, accessibilityRole: onOpen ? "button" : undefined, accessibilityLabel: `${item.title}, ${item.key}, ${meta.label}`, style: ({ pressed }) => ({
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 11,
                        minHeight: 50,
                        paddingVertical: 8,
                        borderTopWidth: idx > 0 ? 1 : 0,
                        borderTopColor: theme.colors.borderDefault,
                        opacity: pressed && onOpen ? 0.72 : 1,
                    }), children: [_jsx(ui.View, { style: { width: 10, height: 10, borderRadius: 5, backgroundColor: meta.dot } }), _jsxs(ui.View, { style: { flex: 1, minWidth: 0 }, children: [_jsx(ui.Text, { numberOfLines: 1, style: { fontSize: 15, lineHeight: 20, fontWeight: "600", color: theme.colors.text }, children: item.title }), _jsx(ui.Text, { numberOfLines: 1, style: { fontSize: 13, lineHeight: 17, marginTop: 1, color: theme.colors.textSecondary }, children: `${item.key}, ${meta.label}` })] }), ui.TeammateAvatar ? (_jsx(ui.TeammateAvatar, { name: item.agentName ?? "Main", role: item.assigneeAgentId ?? "lead", size: 30 })) : item.agentName ? (_jsx(ui.StageTag, { word: item.agentName })) : null] }, `${item.taskId}-${idx}`));
            })] }));
}
/** Inline `issue_duplicate` check prompt rendered in `# issues`. */
export function IssueDuplicateBlockView({ ui: uiProp, messageId, block, onResolve }) {
    const host = useOptionalTasksMobileHost();
    const ui = uiProp ?? host?.ui;
    if (!ui)
        return null;
    const theme = resolveTasksMobileTheme(ui.theme);
    const settled = Boolean(block.resolvedAction);
    return (_jsxs(ui.View, { testID: `issue-duplicate-${messageId}`, style: {
            borderWidth: 1,
            borderRadius: 20,
            paddingHorizontal: 16,
            paddingVertical: 14,
            gap: 4,
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.borderDefault,
        }, children: [_jsx(ui.Text, { style: { fontSize: 13, lineHeight: 17, fontWeight: "600", color: theme.warm.waitingInk }, children: `Matches ${block.existingKey}` }), _jsx(ui.Text, { style: { fontSize: 17, lineHeight: 22, fontWeight: "600", marginTop: 2, color: theme.colors.text }, children: block.existingTitle }), settled ? (_jsx(ui.Text, { style: { fontSize: 15, lineHeight: 21, marginTop: 2, color: theme.colors.textSecondary }, children: block.resolvedAction === "merged"
                    ? `Added to ${block.existingKey}.`
                    : block.createdKey
                        ? `Created ${block.createdKey}.`
                        : "Created a new issue." })) : onResolve ? (_jsxs(ui.View, { style: { flexDirection: "row", gap: 8, marginTop: 12 }, children: [_jsx(ui.Pressable, { testID: `issue-dup-same-${messageId}`, onPress: () => onResolve(messageId, "merge"), accessibilityRole: "button", accessibilityLabel: "Same thing", style: ({ pressed }) => ({
                            flex: 1,
                            height: 44,
                            borderRadius: theme.radius.pill,
                            borderWidth: 1,
                            alignItems: "center",
                            justifyContent: "center",
                            paddingHorizontal: 14,
                            backgroundColor: pressed ? theme.warm.sunPressed : theme.warm.sun,
                            borderColor: "transparent",
                        }), children: _jsx(ui.Text, { style: { fontSize: 15, lineHeight: 19, fontWeight: "600", color: theme.warm.sunInk }, children: "Same thing" }) }), _jsx(ui.Pressable, { testID: `issue-dup-new-${messageId}`, onPress: () => onResolve(messageId, "create_new"), accessibilityRole: "button", accessibilityLabel: "It is new", style: ({ pressed }) => ({
                            flex: 1,
                            height: 44,
                            borderRadius: theme.radius.pill,
                            borderWidth: 1,
                            alignItems: "center",
                            justifyContent: "center",
                            paddingHorizontal: 14,
                            backgroundColor: pressed ? theme.colors.surfaceL3 : theme.colors.surfaceL2,
                            borderColor: theme.colors.borderDefault,
                        }), children: _jsx(ui.Text, { style: { fontSize: 15, lineHeight: 19, fontWeight: "600", color: theme.colors.text }, children: "It is new" }) })] })) : null] }));
}
const DEFAULT_HOW_TASKS_STEPS = [
    "Capture personal tasks in Tasks or track team bugs in # issues.",
    "Every tracked issue gets a finish-line board card and its own thread.",
    "Questions and high-stakes approvals gather in Needs you so nothing slips.",
];
/** Inline `how_tasks_work` guide block rendered in onboarding or help chat turns. */
export function HowTasksWorkBlockView({ ui: uiProp, block, onOpenTasks }) {
    const host = useOptionalTasksMobileHost();
    const ui = uiProp ?? host?.ui;
    if (!ui)
        return null;
    const theme = resolveTasksMobileTheme(ui.theme);
    const title = block?.title?.trim() || "How tasks & issues work";
    const summary = block?.summary?.trim() || "Keep personal follow-ups and agent-driven threads organized in one workspace.";
    const steps = block?.steps && block.steps.length > 0 ? block.steps : DEFAULT_HOW_TASKS_STEPS;
    return (_jsxs(ui.Card, { testID: "how-tasks-work-block", style: {
            borderWidth: 1,
            borderRadius: theme.radius.lg,
            padding: theme.spacing.md,
            gap: theme.spacing.sm,
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.borderDefault,
        }, children: [_jsxs(ui.View, { style: { flexDirection: "row", alignItems: "center", gap: theme.spacing.sm }, children: [_jsx(ui.Icon, { name: "checkbox-outline", size: 18, color: theme.colors.accent }), _jsx(ui.Text, { variant: "headline", children: title })] }), _jsx(ui.Text, { variant: "footnote", tone: "secondary", children: summary }), _jsx(ui.View, { style: { gap: theme.spacing.xs }, children: steps.map((step, idx) => (_jsxs(ui.View, { style: { flexDirection: "row", alignItems: "flex-start", gap: theme.spacing.sm }, children: [_jsx(ui.Text, { variant: "footnote", weight: "600", style: { color: theme.colors.accent }, children: `${idx + 1}.` }), _jsx(ui.Text, { variant: "footnote", style: { flex: 1, color: theme.colors.text }, children: step })] }, `${idx}-${step}`))) }), onOpenTasks ? (_jsx(ui.View, { style: { alignSelf: "flex-start", marginTop: theme.spacing.xs }, children: _jsx(ui.Button, { label: block?.ctaLabel?.trim() || "Open Tasks", variant: "secondary", onPress: onOpenTasks }) })) : null] }));
}
/** Renders any of the 4 Tasks message block kinds (`issue_card`, `issue_list`, `issue_duplicate`, `how_tasks_work`). */
export function renderTasksMobileMessageBlock(kind, payload, context) {
    if (kind === "issue_card" && payload && typeof payload === "object") {
        return (_jsx(IssueCardBlockView, { ui: context.ui, block: payload, onOpen: context.onOpenIssue, onPickOption: context.onPickIssueOption }));
    }
    if (kind === "issue_list" && payload && typeof payload === "object") {
        return _jsx(IssueListBlockView, { ui: context.ui, block: payload, onOpen: context.onOpenIssue });
    }
    if (kind === "issue_duplicate" && payload && typeof payload === "object") {
        return (_jsx(IssueDuplicateBlockView, { ui: context.ui, messageId: context.messageId ?? 0, block: payload, onResolve: context.onResolveDuplicate }));
    }
    if (kind === "how_tasks_work") {
        return (_jsx(HowTasksWorkBlockView, { ui: context.ui, block: payload && typeof payload === "object" ? payload : null, onOpenTasks: context.onOpenTasks }));
    }
    return null;
}
