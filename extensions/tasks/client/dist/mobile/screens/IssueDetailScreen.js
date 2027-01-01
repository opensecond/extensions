import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useCallback, useEffect, useMemo, useState } from "react";
import { PR5_BOARD_STAGES, PR5_STAGE_LABELS, buildWorkItemMetaIndex, extractWorkItemDetailFromThreadDetail, projectPr5IssueDetail, } from "../../work-items.js";
import { triggerHostHaptic, useTasksMobileHost } from "../host.js";
import { WorkItemGlyphBadge } from "./IssuesBoardScreen.js";
function parsePrReference(raw) {
    const trimmed = raw.trim();
    const urlMatch = /^https?:\/\/github\.com\/([^/\s]+\/[^/\s]+)\/pull\/(\d+)/i.exec(trimmed);
    if (urlMatch?.[1] && urlMatch[2]) {
        const num = Number(urlMatch[2]);
        if (Number.isSafeInteger(num) && num > 0)
            return { repo: urlMatch[1], number: num, externalUri: trimmed };
    }
    const refMatch = /^(?:github:)?([^#\s]+\/[^#\s]+)#(\d+)$/i.exec(trimmed);
    if (refMatch?.[1] && refMatch[2]) {
        const num = Number(refMatch[2]);
        if (Number.isSafeInteger(num) && num > 0)
            return { repo: refMatch[1], number: num };
    }
    return null;
}
const CHECK_KINDS = [
    { value: "artifact_attached", label: "Artifact" },
    { value: "owner_accepted", label: "Owner OK" },
    { value: "custom", label: "Custom" },
];
/**
 * Full Mobile Issue Detail screen powered by `../work-items.js`:
 * stage bar & stage transitions, amber owner action box (Accept / Ask changes / Pick choice / Cancel),
 * finish-line parts & proof checks (add / waive / pass / delete), assignments, relations, PR linking,
 * revert-before-ship, inline message composer, and open thread chat.
 */
export function IssueDetailScreen({ threadId, issueKey, host: hostOverride }) {
    const host = useTasksMobileHost(hostOverride);
    const { ui, theme, state, api } = host;
    const [thread, setThread] = useState(null);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);
    const [refreshTick, setRefreshTick] = useState(0);
    const [menuOpen, setMenuOpen] = useState(false);
    const [modal, setModal] = useState(null);
    const [draftText, setDraftText] = useState("");
    const [messageText, setMessageText] = useState("");
    const [sendingMsg, setSendingMsg] = useState(false);
    const [assignAgentId, setAssignAgentId] = useState("");
    const [assignRole, setAssignRole] = useState("contributor");
    const [checkKind, setCheckKind] = useState("artifact_attached");
    const [checkLabel, setCheckLabel] = useState("");
    const [relationTarget, setRelationTarget] = useState("");
    const [relationKind, setRelationKind] = useState("depends_on");
    const [prUrl, setPrUrl] = useState("");
    const reload = useCallback(() => {
        setRefreshTick((t) => t + 1);
        host.refreshState?.().catch(() => undefined);
    }, [host]);
    useEffect(() => {
        const controller = new AbortController();
        setLoading(true);
        setError(null);
        api.workItems
            .getThread(threadId, { signal: controller.signal })
            .then((res) => setThread(res))
            .catch((err) => {
            if (!controller.signal.aborted) {
                setError(err instanceof Error ? err.message : "Could not load issue details");
            }
        })
            .finally(() => {
            if (!controller.signal.aborted)
                setLoading(false);
        });
        return () => controller.abort();
    }, [api, threadId, refreshTick]);
    const detail = useMemo(() => (thread ? extractWorkItemDetailFromThreadDetail(thread) : null), [thread]);
    const metaIndex = useMemo(() => buildWorkItemMetaIndex({
        threads: thread ? [thread] : [],
        issues: state?.issues ?? null,
        rooms: state?.rooms ?? null,
    }), [thread, state?.issues, state?.rooms]);
    const view = useMemo(() => {
        if (!detail)
            return null;
        const meta = metaIndex.byThreadId.get(detail.threadId) ?? metaIndex.byKey.get(detail.key.toLowerCase());
        return projectPr5IssueDetail(detail, meta);
    }, [detail, metaIndex]);
    const enabledAgents = useMemo(() => (state?.agents ?? []).filter((a) => a.enabled), [state?.agents]);
    const taskId = thread?.work?.taskId ?? null;
    const runMutation = (fn, successNote) => {
        if (busy)
            return;
        setBusy(true);
        setError(null);
        fn()
            .then(() => {
            triggerHostHaptic(host, "success");
            if (successNote)
                host.hostUi.notify({ title: successNote, tone: "success" });
            setModal(null);
            reload();
        })
            .catch((err) => {
            setError(err instanceof Error ? err.message : "Action failed");
        })
            .finally(() => setBusy(false));
    };
    const handleAmberButton = (btn) => {
        if (!detail)
            return;
        if (btn.action === "accept") {
            runMutation(() => api.workItems.accept(threadId, {}), "Accepted");
            return;
        }
        if (btn.action === "ask_changes") {
            setDraftText("");
            setModal({ kind: "ask_changes" });
            return;
        }
        if (btn.action === "cancel_issue") {
            runMutation(() => api.workItems.transitionStage(threadId, { stage: "canceled", reason: "Canceled by owner" }), "Issue canceled");
            return;
        }
        if (btn.action === "pick_choice" && btn.choice) {
            const choice = btn.choice;
            const hasPendingOwnerCheck = detail.proofChecks.some((c) => c.kind === "owner_accepted" && c.status === "pending");
            runMutation(async () => {
                if (taskId != null) {
                    await api.tasks.message(taskId, { text: choice }, threadId);
                }
                else {
                    await host.http.post(`/api/threads/${encodeURIComponent(String(threadId))}/messages`, { text: choice });
                }
                if (hasPendingOwnerCheck) {
                    await api.workItems.accept(threadId, { note: choice });
                }
            }, "Answer sent");
        }
    };
    const handleSendMessage = () => {
        const clean = messageText.trim();
        if (!clean || sendingMsg)
            return;
        setSendingMsg(true);
        setError(null);
        const send = taskId != null
            ? api.tasks.message(taskId, { text: clean }, threadId)
            : host.http.post(`/api/threads/${encodeURIComponent(String(threadId))}/messages`, { text: clean });
        send
            .then(() => {
            setMessageText("");
            reload();
        })
            .catch((err) => {
            setError(err instanceof Error ? err.message : "Could not send message");
        })
            .finally(() => setSendingMsg(false));
    };
    const openThreadChat = () => {
        if (host.onOpenThread) {
            host.onOpenThread(threadId, { push: true });
            return;
        }
        host.navigation.openRoute("Chat", { room: threadId });
    };
    const menuActions = [
        { label: "Change stage", icon: "swap-horizontal-outline", onPress: () => setModal({ kind: "stage" }) },
        {
            label: "Assign lead or helper",
            icon: "person-add-outline",
            onPress: () => {
                setAssignAgentId(enabledAgents[0]?.id ?? "");
                setModal({ kind: "assign" });
            },
        },
        {
            label: "Add proof check",
            icon: "checkmark-circle-outline",
            onPress: () => {
                setCheckLabel("");
                setModal({ kind: "add_check" });
            },
        },
        {
            label: "Link dependency or regression",
            icon: "git-branch-outline",
            onPress: () => {
                setRelationTarget("");
                setModal({ kind: "add_relation" });
            },
        },
        {
            label: "Link pull request",
            icon: "git-pull-request-outline",
            onPress: () => {
                setPrUrl("");
                setModal({ kind: "link_pr" });
            },
        },
        ...(detail?.stage === "done"
            ? [
                {
                    label: "Revert before ship",
                    icon: "arrow-undo-outline",
                    onPress: () => runMutation(() => api.workItems.revertBeforeShip(threadId, { reason: "Reverted from Mobile" }), "Moved back to review"),
                },
            ]
            : []),
        { label: "Open thread chat", icon: "chatbubble-outline", onPress: openThreadChat },
        ...(view?.canCancel
            ? [
                {
                    label: "Cancel issue",
                    icon: "close-circle-outline",
                    destructive: true,
                    dividerBefore: true,
                    onPress: () => runMutation(() => api.workItems.transitionStage(threadId, { stage: "canceled", reason: "Canceled by owner" }), "Canceled"),
                },
            ]
            : []),
    ];
    const stageActions = PR5_BOARD_STAGES.map((st) => ({
        label: PR5_STAGE_LABELS[st],
        onPress: () => {
            const targetStage = st;
            runMutation(() => api.workItems.transitionStage(threadId, { stage: targetStage, ...(targetStage === "done" ? { manualClose: true } : {}) }), `Moved to ${PR5_STAGE_LABELS[st]}`);
        },
    }));
    return (_jsxs(ui.Screen, { testID: `mobile-issue-detail-${threadId}`, scroll: true, refreshing: loading, onRefresh: reload, children: [_jsxs(ui.View, { style: { gap: theme.spacing.md }, children: [_jsxs(ui.View, { style: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: theme.spacing.sm }, children: [_jsx(ui.StageTag, { word: view?.key ?? issueKey ?? `#${threadId}` }), _jsxs(ui.View, { style: { flexDirection: "row", alignItems: "center", gap: theme.spacing.xs }, children: [_jsx(ui.Button, { label: "Chat", icon: "chatbubble-outline", variant: "secondary", onPress: openThreadChat }), _jsx(ui.Button, { testID: "issue-detail-actions-btn", label: "Actions", variant: "secondary", onPress: () => setMenuOpen(true) })] })] }), loading && !view ? (_jsx(ui.Text, { tone: "secondary", children: "Loading issue\u2026" })) : !view || !detail ? (_jsxs(ui.View, { style: { gap: theme.spacing.sm }, children: [_jsx(ui.Text, { tone: "secondary", children: error ?? "No finish-line details are saved yet." }), _jsx(ui.Button, { label: "Retry", variant: "secondary", onPress: reload })] })) : (_jsxs(_Fragment, { children: [_jsx(ui.View, { testID: "mobile-issue-stage-bar", style: { flexDirection: "row", gap: 6 }, children: PR5_BOARD_STAGES.map((st, idx) => {
                                    const filled = view.stageIndex >= 0 && idx <= view.stageIndex;
                                    const current = idx === view.stageIndex;
                                    const barColor = view.stageBarTone === "verified_done" ? theme.colors.done : filled ? theme.colors.text : theme.colors.border;
                                    return (_jsxs(ui.View, { style: { flex: 1, gap: 4 }, children: [_jsx(ui.View, { style: { height: 4, borderRadius: 2, backgroundColor: barColor } }), _jsx(ui.Text, { numberOfLines: 1, style: {
                                                    fontSize: 11,
                                                    fontWeight: current ? "600" : "500",
                                                    color: current ? theme.colors.text : theme.colors.textTertiary,
                                                }, children: PR5_STAGE_LABELS[st] })] }, st));
                                }) }), _jsx(ui.Text, { variant: "title", weight: "700", children: view.title }), view.amberBox ? (_jsxs(ui.View, { testID: "mobile-issue-amber-box", style: {
                                    borderWidth: 1,
                                    borderRadius: theme.radius.lg,
                                    padding: theme.spacing.md,
                                    gap: theme.spacing.sm,
                                    backgroundColor: theme.warm.sunFill,
                                    borderColor: theme.warm.sunLine,
                                }, children: [_jsx(ui.Text, { style: { fontSize: 15, fontWeight: "600", color: theme.warm.waitingInk }, children: view.amberBox.title }), view.amberBox.body ? _jsx(ui.Text, { style: { fontSize: 14, color: theme.colors.text }, children: view.amberBox.body }) : null, _jsx(ui.View, { style: { flexDirection: "row", flexWrap: "wrap", gap: theme.spacing.sm }, children: view.amberBox.buttons.map((btn) => {
                                            const isPrimary = !view.amberBox?.equalWeight && btn.kind === "primary";
                                            return (_jsx(ui.Button, { testID: `mobile-issue-amber-btn-${btn.id}`, label: btn.label, variant: isPrimary ? "primary" : "secondary", disabled: busy, onPress: () => handleAmberButton(btn) }, btn.id));
                                        }) })] })) : view.sentence ? (_jsxs(ui.Text, { tone: "secondary", children: [_jsx(ui.Text, { weight: "600", children: view.sentence.bold }), ` ${view.sentence.rest}`] })) : null, view.parts.length > 0 ? (_jsx(ui.Section, { title: "Finish line", count: view.parts.length, children: view.parts.map((part) => (_jsx(ui.ListRow, { testID: `mobile-issue-part-${part.threadId}`, title: part.title, subtitle: part.subtitle, trailing: _jsx(WorkItemGlyphBadge, { ui: ui, state: part.cornerGlyph ?? "hollow", size: 16 }) }, part.threadId))) })) : null, detail.proofChecks.length > 0 ? (_jsx(ui.Section, { title: "Proof checks", count: detail.proofChecks.length, children: detail.proofChecks.map((check) => {
                                    const glyph = check.status === "passed" ? "ok" : check.status === "failed" ? "bad" : check.status === "waived" ? "x" : "hollow";
                                    return (_jsx(ui.ListRow, { testID: `mobile-issue-check-${check.id}`, title: check.label, subtitle: `${check.kind} · ${check.status}${check.required ? "" : " (optional)"}`, trailing: _jsx(WorkItemGlyphBadge, { ui: ui, state: glyph, size: 16 }), onPress: check.status === "pending" || check.status === "failed"
                                            ? () => {
                                                setDraftText("");
                                                setModal({ kind: "waive_check", targetThreadId: threadId, checkId: check.id, label: check.label });
                                            }
                                            : undefined }, check.id));
                                }) })) : null, _jsxs(ui.Section, { title: "Assignments", children: [detail.lead ? (_jsx(ui.ListRow, { icon: "person-circle-outline", title: detail.lead.displayName, subtitle: "Lead" })) : (_jsx(ui.ListRow, { icon: "person-add-outline", title: "No lead assigned", subtitle: "Tap to assign a lead or helper", onPress: () => {
                                            setAssignAgentId(enabledAgents[0]?.id ?? "");
                                            setModal({ kind: "assign" });
                                        } })), (detail.helpers ?? []).map((helper) => (_jsx(ui.ListRow, { icon: "people-outline", title: helper.displayName, subtitle: helper.role, onLongPress: () => runMutation(() => api.workItems.removeAssignment(threadId, helper.id), "Removed assignment") }, helper.id)))] }), view.buildChip || view.regressionChip ? (_jsxs(ui.View, { style: { flexDirection: "row", flexWrap: "wrap", gap: theme.spacing.xs }, children: [view.buildChip ? _jsx(ui.Chip, { label: view.buildChip.label, tone: view.buildChip.isShipped ? "success" : "neutral" }) : null, view.regressionChip ? _jsx(ui.Chip, { label: view.regressionChip.label, tone: "warn" }) : null] })) : null, _jsxs(ui.Card, { style: {
                                    padding: theme.spacing.md,
                                    borderRadius: theme.radius.lg,
                                    borderWidth: 1,
                                    borderColor: theme.colors.borderDefault,
                                    backgroundColor: theme.colors.surface,
                                    gap: theme.spacing.sm,
                                }, children: [_jsxs(ui.View, { style: { flexDirection: "row", alignItems: "center", gap: theme.spacing.sm }, children: [_jsx(WorkItemGlyphBadge, { ui: ui, state: view.finishRow.glyph, size: 18 }), _jsxs(ui.View, { style: { flex: 1 }, children: [_jsx(ui.Text, { weight: "600", children: view.finishRow.title }), _jsx(ui.Text, { variant: "footnote", tone: "secondary", children: view.finishRow.subtitle })] })] }), view.finishRow.showCloseByHand ? (_jsx(ui.Button, { testID: "issue-detail-manual-close", label: "Close by hand", variant: "secondary", disabled: busy, onPress: () => runMutation(() => api.workItems.transitionStage(threadId, { stage: "done", manualClose: true, reason: "Closed by owner" }), "Issue closed") })) : null] }), _jsxs(ui.View, { style: { flexDirection: "row", alignItems: "center", gap: theme.spacing.sm }, children: [_jsx(ui.TextInput, { testID: "issue-detail-composer", value: messageText, onChangeText: setMessageText, placeholder: view.composerPlaceholder, placeholderTextColor: theme.colors.textTertiary, returnKeyType: "send", onSubmitEditing: handleSendMessage, style: {
                                            flex: 1,
                                            fontSize: 15,
                                            paddingHorizontal: 14,
                                            paddingVertical: 10,
                                            borderRadius: theme.radius.pill,
                                            borderWidth: 1,
                                            borderColor: theme.colors.borderDefault,
                                            backgroundColor: theme.colors.surface,
                                            color: theme.colors.text,
                                        } }), _jsx(ui.Button, { testID: "issue-detail-send", label: "Send", loading: sendingMsg, disabled: sendingMsg || messageText.trim() === "", onPress: handleSendMessage })] })] })), error ? (_jsx(ui.Text, { variant: "footnote", tone: "danger", children: error })) : null] }), _jsx(ui.ActionSheet, { visible: menuOpen, title: view?.key ?? "Issue actions", actions: menuActions, onClose: () => setMenuOpen(false) }), _jsx(ui.ActionSheet, { visible: modal?.kind === "stage", title: "Move to stage", actions: stageActions, onClose: () => setModal(null) }), _jsx(ui.Sheet, { visible: modal?.kind === "ask_changes", title: "Ask for changes", onClose: () => setModal(null), children: _jsxs(ui.View, { style: { gap: theme.spacing.sm }, children: [_jsx(ui.TextInput, { value: draftText, onChangeText: setDraftText, multiline: true, placeholder: "Describe what needs to change\u2026", placeholderTextColor: theme.colors.textTertiary, style: {
                                minHeight: 80,
                                borderWidth: 1,
                                borderColor: theme.colors.borderDefault,
                                borderRadius: theme.radius.md,
                                padding: 12,
                                fontSize: 15,
                                color: theme.colors.text,
                            } }), _jsx(ui.Button, { label: "Send feedback", loading: busy, disabled: busy || draftText.trim() === "", onPress: () => runMutation(async () => {
                                await api.workItems.transitionStage(threadId, { stage: "working", reason: draftText.trim() });
                                if (taskId != null)
                                    await api.tasks.message(taskId, { text: draftText.trim() }, threadId);
                            }, "Requested changes") })] }) }), _jsx(ui.Sheet, { visible: modal?.kind === "add_check", title: "Add proof check", onClose: () => setModal(null), children: _jsxs(ui.View, { style: { gap: theme.spacing.sm }, children: [_jsx(ui.Segmented, { options: CHECK_KINDS, value: checkKind, onChange: (next) => setCheckKind(next), accessibilityLabel: "Check kind" }), _jsx(ui.TextInput, { value: checkLabel, onChangeText: setCheckLabel, placeholder: "What proves this is done?", placeholderTextColor: theme.colors.textTertiary, style: {
                                borderWidth: 1,
                                borderColor: theme.colors.borderDefault,
                                borderRadius: theme.radius.md,
                                padding: 12,
                                fontSize: 15,
                                color: theme.colors.text,
                            } }), _jsx(ui.Button, { label: "Add check", loading: busy, disabled: busy || checkLabel.trim() === "", onPress: () => runMutation(() => api.workItems.addCheck(threadId, { kind: checkKind, label: checkLabel.trim(), required: true }), "Check added") })] }) }), _jsx(ui.Sheet, { visible: modal?.kind === "waive_check", title: modal?.kind === "waive_check" ? modal.label : "Update check", onClose: () => setModal(null), children: _jsxs(ui.View, { style: { gap: theme.spacing.sm }, children: [_jsx(ui.TextInput, { value: draftText, onChangeText: setDraftText, placeholder: "Reason or note (optional)", placeholderTextColor: theme.colors.textTertiary, style: {
                                borderWidth: 1,
                                borderColor: theme.colors.borderDefault,
                                borderRadius: theme.radius.md,
                                padding: 12,
                                fontSize: 15,
                                color: theme.colors.text,
                            } }), _jsxs(ui.View, { style: { flexDirection: "row", gap: theme.spacing.sm }, children: [_jsx(ui.Button, { label: "Mark passed", variant: "primary", disabled: busy, onPress: () => {
                                        if (modal?.kind !== "waive_check")
                                            return;
                                        runMutation(() => api.workItems.updateCheck(modal.targetThreadId, modal.checkId, {
                                            status: "passed",
                                        }), "Check passed");
                                    } }), _jsx(ui.Button, { label: "Waive", variant: "secondary", disabled: busy, onPress: () => {
                                        if (modal?.kind !== "waive_check")
                                            return;
                                        runMutation(() => api.workItems.updateCheck(modal.targetThreadId, modal.checkId, {
                                            status: "waived",
                                            waiveReason: draftText.trim() || "Waived by owner",
                                        }), "Check waived");
                                    } })] })] }) }), _jsx(ui.Sheet, { visible: modal?.kind === "assign", title: "Assign lead or helper", onClose: () => setModal(null), children: _jsxs(ui.View, { style: { gap: theme.spacing.sm }, children: [_jsx(ui.Segmented, { options: [
                                { value: "lead", label: "Lead" },
                                { value: "contributor", label: "Helper" },
                                { value: "reviewer", label: "Reviewer" },
                            ], value: assignRole, onChange: (next) => setAssignRole(next), accessibilityLabel: "Assignment role" }), _jsx(ui.View, { style: { flexDirection: "row", flexWrap: "wrap", gap: theme.spacing.xs }, children: enabledAgents.map((agent) => (_jsx(ui.Chip, { label: agent.name, selected: assignAgentId === agent.id, onPress: () => setAssignAgentId(agent.id) }, agent.id))) }), _jsx(ui.Button, { label: "Save assignment", loading: busy, disabled: busy || assignAgentId.trim() === "", onPress: () => runMutation(() => api.workItems.upsertAssignment(threadId, {
                                principalKind: "agent",
                                agentId: assignAgentId.trim(),
                                role: assignRole,
                            }), "Assignment saved") })] }) }), _jsx(ui.Sheet, { visible: modal?.kind === "add_relation", title: "Link issue", onClose: () => setModal(null), children: _jsxs(ui.View, { style: { gap: theme.spacing.sm }, children: [_jsx(ui.Segmented, { options: [
                                { value: "depends_on", label: "Depends on" },
                                { value: "regression_of", label: "Regression of" },
                            ], value: relationKind, onChange: (next) => setRelationKind(next), accessibilityLabel: "Relation kind" }), _jsx(ui.TextInput, { value: relationTarget, onChangeText: setRelationTarget, placeholder: "Target thread ID (e.g. 42)", placeholderTextColor: theme.colors.textTertiary, style: {
                                borderWidth: 1,
                                borderColor: theme.colors.borderDefault,
                                borderRadius: theme.radius.md,
                                padding: 12,
                                fontSize: 15,
                                color: theme.colors.text,
                            } }), _jsx(ui.Button, { label: "Add link", loading: busy, disabled: busy || !/^\d+$/.test(relationTarget.trim()), onPress: () => runMutation(() => api.workItems.addRelation(threadId, {
                                kind: relationKind,
                                toThreadId: Number(relationTarget.trim()),
                            }), "Relation added") })] }) }), _jsx(ui.Sheet, { visible: modal?.kind === "link_pr", title: "Link pull request", onClose: () => setModal(null), children: _jsxs(ui.View, { style: { gap: theme.spacing.sm }, children: [_jsx(ui.TextInput, { value: prUrl, onChangeText: setPrUrl, placeholder: "https://github.com/org/repo/pull/123", placeholderTextColor: theme.colors.textTertiary, autoCapitalize: "none", autoCorrect: false, style: {
                                borderWidth: 1,
                                borderColor: theme.colors.borderDefault,
                                borderRadius: theme.radius.md,
                                padding: 12,
                                fontSize: 15,
                                color: theme.colors.text,
                            } }), _jsx(ui.Button, { label: "Link PR", loading: busy, disabled: busy || parsePrReference(prUrl) === null, onPress: () => {
                                const parsed = parsePrReference(prUrl);
                                if (!parsed)
                                    return;
                                runMutation(() => api.workItems.linkPr(threadId, parsed), "Pull request linked");
                            } })] }) })] }));
}
export default IssueDetailScreen;
