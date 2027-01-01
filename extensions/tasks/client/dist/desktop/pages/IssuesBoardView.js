import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { RADII, SPACING, TYPOGRAPHY } from "@opensecond/design-tokens";
import { DEFAULT_DONE_WINDOW_DAYS, PR5_BOARD_STAGES, PR5_EMPTY_STAGE_COPY, PR5_STAGE_LABELS, buildWorkItemMetaIndex, computePr5BoardCounts, projectIssuesBoard, projectPr5BoardCard, } from "../../work-items.js";
import { useTasksDesktopHost } from "../host.js";
import { AvatarBadge, IssueEmblem, TasksDesktopIcon, WorkItemGlyph } from "../icons.js";
import { DesktopButton, DesktopModal, DesktopSegmentedControl } from "../primitives.js";
import { DESKTOP_INPUT_STYLE, DESKTOP_PAGE_STYLE, DESKTOP_TEXTAREA_STYLE, TASKS_TOKENS } from "../theme.js";
import { IssueDetailPanel } from "./IssueDetailPanel.js";
import { OlderIssuesPanel } from "./OlderIssuesPanel.js";
function IssueBoardCard({ card, selected, onSelect, }) {
    return (_jsxs("button", { type: "button", "data-testid": `issue-board-card-${card.threadId}`, "data-stage": card.stage, "data-key": card.key, onClick: () => onSelect(card.threadId), style: {
            display: "flex",
            flexDirection: "column",
            width: "100%",
            textAlign: "left",
            padding: 12,
            borderRadius: 14,
            border: `1px solid ${selected ? TASKS_TOKENS.text : card.isAmberCard ? TASKS_TOKENS.warn : TASKS_TOKENS.borderLight}`,
            backgroundColor: card.isAmberCard ? TASKS_TOKENS.sunSoft : TASKS_TOKENS.cardBg,
            cursor: "pointer",
            boxShadow: selected ? `0 0 0 1px ${TASKS_TOKENS.text}` : TASKS_TOKENS.shadowSm,
        }, children: [_jsx("div", { style: { marginBottom: 6, fontSize: TYPOGRAPHY.body.fontSize, fontWeight: 600, color: TASKS_TOKENS.text }, children: card.title }), _jsxs("div", { style: {
                    display: "flex",
                    alignItems: "flex-start",
                    gap: 6,
                    fontSize: TYPOGRAPHY.caption.fontSize,
                    fontWeight: card.isNeedsYou || card.isFailed ? 600 : 400,
                    color: card.isNeedsYou ? TASKS_TOKENS.sunText : card.isFailed ? TASKS_TOKENS.danger : TASKS_TOKENS.textMuted,
                }, children: [!card.isNeedsYou ? _jsx(WorkItemGlyph, { state: card.glyph, size: 15, style: { marginTop: 2 } }) : null, _jsx("span", { style: { flex: 1, minWidth: 0 }, children: card.statusText })] }), _jsxs("div", { style: { marginTop: 10, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }, children: [card.lead ? (_jsxs("div", { style: { display: "flex", alignItems: "center", gap: 6, minWidth: 0 }, children: [_jsx(AvatarBadge, { name: card.lead.displayName, seed: card.lead.agentId ?? card.lead.displayName, size: 24 }), _jsx("span", { style: {
                                    fontSize: TYPOGRAPHY.caption.fontSize,
                                    fontWeight: 600,
                                    color: TASKS_TOKENS.text,
                                    overflow: "hidden",
                                    textOverflow: "ellipsis",
                                    whiteSpace: "nowrap",
                                }, children: card.lead.displayName }), card.visibleHelpers.length > 0 ? (_jsx("span", { style: { display: "inline-flex", alignItems: "center" }, children: card.visibleHelpers.map((helper, idx) => (_jsx("span", { style: { marginLeft: idx > 0 ? -5 : 0 }, children: _jsx(AvatarBadge, { name: helper.displayName, seed: helper.agentId ?? helper.displayName, size: 18 }) }, helper.id))) })) : null, card.extraHelperCount > 0 ? (_jsxs("span", { style: { fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textFaint }, children: ["+", card.extraHelperCount] })) : null] })) : (_jsxs("div", { style: { display: "flex", alignItems: "center", gap: 6, fontSize: TYPOGRAPHY.caption.fontSize, color: TASKS_TOKENS.textMuted }, children: [_jsx(WorkItemGlyph, { state: "q", size: 18 }), _jsx("span", { children: "No lead yet" })] })), _jsx("span", { "data-testid": `issue-card-corner-${card.threadId}`, style: {
                            flexShrink: 0,
                            fontSize: TYPOGRAPHY.micro.fontSize,
                            fontWeight: 600,
                            color: card.isRegressionCorner || card.isBuildCorner ? TASKS_TOKENS.textMuted : TASKS_TOKENS.textFaint,
                        }, children: card.cornerLabel })] })] }));
}
/**
 * Full 4-column Issues Kanban Board (`To do`, `Working`, `In review`, `Done`) powered by
 * `projectIssuesBoard`, `projectPr5BoardCard`, `computePr5BoardCounts`, and `PR5_BOARD_STAGES`.
 * Usable both as a standalone route and inside `# issues` via `roomViewOverrides`.
 */
export function IssuesBoardView({ roomId, spaceId: spaceIdProp, showHeader = true, mode, onChangeMode, host: hostProp, }) {
    const { api, ui, state, actions, isPreview } = useTasksDesktopHost(hostProp);
    const activeSpaceId = spaceIdProp !== undefined ? spaceIdProp : (state.activeSpaceId ?? null);
    const effectiveRoomId = roomId ?? state.activeRoomId ?? 1;
    const [panel, setPanel] = useState(null);
    const [boardRevision, setBoardRevision] = useState(0);
    const [boardRes, setBoardRes] = useState(null);
    const [threads, setThreads] = useState([]);
    const [loading, setLoading] = useState(!isPreview);
    const [reportOpen, setReportOpen] = useState(false);
    const [reportTitle, setReportTitle] = useState("");
    const [reportDetails, setReportDetails] = useState("");
    const [reporting, setReporting] = useState(false);
    const seqRef = useRef(0);
    const fetchBoard = useCallback(async () => {
        const reqSeq = ++seqRef.current;
        if (isPreview || !api) {
            setLoading(false);
            return;
        }
        setLoading(true);
        try {
            const [board, threadList] = await Promise.all([
                api.workItems.getBoard({
                    spaceId: activeSpaceId ?? undefined,
                    includeBacklog: false,
                    doneWindowDays: DEFAULT_DONE_WINDOW_DAYS,
                }),
                actions.listThreads
                    ? actions.listThreads({ spaceId: activeSpaceId ?? undefined, limit: 200 }).catch(() => ({ threads: [] }))
                    : Promise.resolve({ threads: [] }),
            ]);
            if (seqRef.current !== reqSeq)
                return;
            setBoardRes(board);
            setThreads(threadList.threads ?? []);
        }
        catch {
            // Keep local fallback projection.
        }
        finally {
            if (seqRef.current === reqSeq)
                setLoading(false);
        }
    }, [actions, activeSpaceId, api, isPreview]);
    useEffect(() => {
        fetchBoard().catch(() => undefined);
        return () => {
            seqRef.current += 1;
        };
    }, [boardRevision, fetchBoard, state.issues]);
    const projectedBoard = useMemo(() => {
        if (boardRes) {
            return {
                spaceId: boardRes.spaceId,
                doneWindowDays: boardRes.doneWindowDays,
                needsYou: boardRes.needsYou,
                columns: boardRes.columns,
                olderDone: [],
                olderDoneCount: boardRes.olderDoneCount,
                canceled: [],
                canceledCount: boardRes.canceledCount,
            };
        }
        return projectIssuesBoard(threads, {
            spaceId: activeSpaceId ?? undefined,
            includeBacklog: false,
            doneWindowDays: DEFAULT_DONE_WINDOW_DAYS,
        });
    }, [activeSpaceId, boardRes, threads]);
    const counts = useMemo(() => computePr5BoardCounts(projectedBoard), [projectedBoard]);
    const metaIndex = useMemo(() => buildWorkItemMetaIndex({ threads, issues: state.issues, rooms: state.rooms }), [state.issues, state.rooms, threads]);
    const cardsByStage = useMemo(() => {
        const mapStage = (items) => items.map((item) => {
            const meta = metaIndex.byThreadId.get(item.threadId) ?? metaIndex.byKey.get(item.key.toLowerCase());
            return projectPr5BoardCard(item, meta);
        });
        return {
            todo: mapStage(projectedBoard.columns.todo),
            working: mapStage(projectedBoard.columns.working),
            in_review: mapStage(projectedBoard.columns.inReview),
            done: mapStage(projectedBoard.columns.done),
        };
    }, [metaIndex, projectedBoard]);
    const handleReportSubmit = async (e) => {
        e.preventDefault();
        const title = reportTitle.trim();
        if (!title || reporting)
            return;
        setReporting(true);
        try {
            if (!isPreview && api) {
                await api.issues.track({
                    spaceId: activeSpaceId ?? undefined,
                    channelId: effectiveRoomId,
                    text: reportDetails.trim() ? `${title}\n\n${reportDetails.trim()}` : title,
                });
                setBoardRevision((v) => v + 1);
                await actions.refreshState?.(effectiveRoomId);
            }
            ui.notify({ title: `Reported "${title}"`, tone: "success" });
            setReportOpen(false);
            setReportTitle("");
            setReportDetails("");
        }
        catch (err) {
            ui.notify({ title: "Could not report issue", body: err instanceof Error ? err.message : undefined, tone: "danger" });
        }
        finally {
            setReporting(false);
        }
    };
    const selectedThreadId = panel?.kind === "issue" ? panel.threadId : null;
    return (_jsxs("div", { "data-testid": "issues-board-view", style: DESKTOP_PAGE_STYLE, children: [showHeader ? (_jsxs("header", { style: {
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: SPACING.md,
                    padding: `${SPACING.sm}px ${SPACING.lg}px`,
                    borderBottom: `1px solid ${TASKS_TOKENS.borderLight}`,
                    flexShrink: 0,
                    flexWrap: "wrap",
                }, children: [_jsxs("div", { style: { display: "flex", alignItems: "center", gap: 10 }, children: [_jsx(IssueEmblem, { size: 20 }), _jsxs("div", { children: [_jsx("div", { style: { fontSize: TYPOGRAPHY.title.fontSize, fontWeight: 700, color: TASKS_TOKENS.text }, children: "Issues" }), _jsxs("div", { style: { fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textMuted }, children: [counts.openTotal, " open", counts.needsYouCount > 0 ? ` · ${counts.needsYouCount} needs you` : ""] })] })] }), _jsxs("div", { style: { display: "flex", alignItems: "center", gap: 8 }, children: [mode && onChangeMode ? (_jsx(DesktopSegmentedControl, { ariaLabel: "Issues room mode", testId: "issues-room-mode", value: mode, onChange: onChangeMode, options: [
                                    { value: "chat", label: "Chat" },
                                    { value: "board", label: "Board" },
                                ] })) : null, _jsx(DesktopButton, { variant: "secondary", icon: "search", onClick: () => setPanel({ kind: "older" }), children: "Older" }), _jsx(DesktopButton, { variant: "primary", icon: "plus", testId: "issues-report-btn", onClick: () => setReportOpen(true), children: "Report issue" })] })] })) : null, _jsxs("div", { style: { position: "relative", display: "flex", flex: 1, minHeight: 0, overflow: "hidden" }, children: [_jsx("div", { style: { flex: 1, minHeight: 0, overflow: "auto", padding: SPACING.lg }, children: loading && !boardRes && threads.length === 0 ? (_jsx("div", { style: { padding: 12, color: TASKS_TOKENS.textFaint }, children: "Loading board\u2026" })) : (_jsx("div", { style: {
                                display: "grid",
                                gridTemplateColumns: "repeat(4, minmax(240px, 1fr))",
                                gap: SPACING.md,
                                alignItems: "start",
                            }, children: PR5_BOARD_STAGES.map((stage) => {
                                const cards = cardsByStage[stage];
                                return (_jsxs("section", { "data-testid": `issues-column-${stage}`, "aria-label": PR5_STAGE_LABELS[stage], style: {
                                        display: "flex",
                                        flexDirection: "column",
                                        gap: 10,
                                        padding: 12,
                                        borderRadius: RADII.lg,
                                        backgroundColor: TASKS_TOKENS.bgSecondary,
                                        border: `1px solid ${TASKS_TOKENS.borderLight}`,
                                    }, children: [_jsxs("header", { style: {
                                                display: "flex",
                                                alignItems: "center",
                                                justifyContent: "space-between",
                                                fontSize: TYPOGRAPHY.caption.fontSize,
                                                fontWeight: 700,
                                                color: TASKS_TOKENS.text,
                                            }, children: [_jsx("span", { children: PR5_STAGE_LABELS[stage] }), _jsx("span", { "data-testid": `issues-column-count-${stage}`, style: {
                                                        padding: "1px 7px",
                                                        borderRadius: RADII.full,
                                                        backgroundColor: TASKS_TOKENS.surface,
                                                        color: TASKS_TOKENS.textMuted,
                                                        fontSize: TYPOGRAPHY.micro.fontSize,
                                                    }, children: cards.length })] }), cards.length === 0 ? (_jsx("p", { "data-testid": `issues-column-empty-${stage}`, style: { margin: "6px 0", fontSize: TYPOGRAPHY.caption.fontSize, color: TASKS_TOKENS.textFaint }, children: PR5_EMPTY_STAGE_COPY[stage] })) : (cards.map((card) => (_jsx(IssueBoardCard, { card: card, selected: selectedThreadId === card.threadId, onSelect: (tId) => setPanel({ kind: "issue", threadId: tId }) }, card.threadId)))), stage === "done" ? (_jsxs("button", { type: "button", "data-testid": "issues-find-older-btn", onClick: () => setPanel({ kind: "older" }), style: {
                                                display: "inline-flex",
                                                alignItems: "center",
                                                gap: 6,
                                                padding: "6px 4px",
                                                border: "none",
                                                background: "transparent",
                                                color: TASKS_TOKENS.textMuted,
                                                fontSize: TYPOGRAPHY.caption.fontSize,
                                                fontWeight: 600,
                                                cursor: "pointer",
                                            }, children: [_jsx(TasksDesktopIcon, { name: "search", size: 14 }), "Find older or cancelled"] })) : null] }, stage));
                            }) })) }), panel?.kind === "issue" ? (_jsx(IssueDetailPanel, { threadId: panel.threadId, hostRoomId: effectiveRoomId, host: hostProp, onSelectThread: (tId) => setPanel({ kind: "issue", threadId: tId }), onClose: () => setPanel(null), onMutated: () => {
                            setBoardRevision((v) => v + 1);
                            actions.refreshState?.(effectiveRoomId).catch(() => undefined);
                        } })) : null, panel?.kind === "older" ? (_jsx(OlderIssuesPanel, { spaceId: activeSpaceId, host: hostProp, onSelectThread: (tId) => setPanel({ kind: "issue", threadId: tId }), onClose: () => setPanel(null) })) : null] }), _jsx(DesktopModal, { open: reportOpen, onClose: () => setReportOpen(false), testId: "report-issue-modal", title: "Report an issue", description: "Track a bug, follow-up, or work item on the Space issues board.", footer: _jsxs(_Fragment, { children: [_jsx(DesktopButton, { variant: "ghost", onClick: () => setReportOpen(false), children: "Cancel" }), _jsx(DesktopButton, { variant: "primary", disabled: !reportTitle.trim() || reporting, onClick: () => {
                                handleReportSubmit({ preventDefault: () => undefined }).catch(() => undefined);
                            }, children: reporting ? "Reporting…" : "Report issue" })] }), children: _jsxs("form", { onSubmit: (e) => {
                        handleReportSubmit(e).catch(() => undefined);
                    }, style: { display: "flex", flexDirection: "column", gap: SPACING.sm }, children: [_jsx("input", { type: "text", value: reportTitle, onChange: (e) => setReportTitle(e.target.value), placeholder: "Short issue summary", style: DESKTOP_INPUT_STYLE }), _jsx("textarea", { value: reportDetails, onChange: (e) => setReportDetails(e.target.value), rows: 4, placeholder: "Steps to reproduce, impact, or acceptance criteria\u2026", style: DESKTOP_TEXTAREA_STYLE })] }) })] }));
}
