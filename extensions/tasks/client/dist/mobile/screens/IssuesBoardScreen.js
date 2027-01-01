import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useCallback, useEffect, useMemo, useState } from "react";
import { PR5_BOARD_STAGES, PR5_EMPTY_STAGE_COPY, PR5_STAGE_LABELS, buildWorkItemMetaIndex, computePr5BoardCounts, findWorkItems, projectIssuesBoard, projectLegacyOlderIssuesFallback, projectPr5BoardCard, projectPr5OlderIssues, } from "../../work-items.js";
import { TASKS_MOBILE_ROUTE_IDS, openTasksMobileRoute, resolveTasksMobileTheme, useTasksMobileHost, } from "../host.js";
/** Maps a PR 5 work-item glyph kind to an icon name + semantic color. */
export function WorkItemGlyphBadge({ ui, state, size = 16, }) {
    const theme = resolveTasksMobileTheme(ui.theme);
    const map = {
        ok: { icon: "checkmark-circle", color: theme.colors.done },
        hand: { icon: "hand-left-outline", color: theme.colors.done },
        go: { icon: "play-circle", color: theme.colors.accent },
        need: { icon: "alert-circle", color: theme.warm.waitingInk },
        ask: { icon: "help-circle", color: theme.warm.waitingInk },
        x: { icon: "close-circle-outline", color: theme.colors.textTertiary },
        q: { icon: "help-circle-outline", color: theme.colors.textTertiary },
        hollow: { icon: "ellipse-outline", color: theme.colors.textSecondary },
        bad: { icon: "warning", color: theme.colors.danger },
    };
    const spec = map[state];
    return _jsx(ui.Icon, { name: spec.icon, size: size, color: spec.color });
}
/**
 * Mobile Issues Board view powered by `../work-items.js`:
 * - Top amber "N need(s) you" banner when items await owner decisions or acceptance
 * - 4-stage segmented bar (`To do`, `Working`, `In review`, `Done`, real live counts, no Backlog)
 * - Finish-line issue cards with lead/helpers & status glyphs
 * - Ends `Done` with "Find older or cancelled"
 */
export function IssuesBoardView({ host: hostOverride, roomId, spaceId = null, topInset = 0, bottomInset = 0, initialStage = "working", onOpenIssue, onOpenOlderIssues, }) {
    const host = useTasksMobileHost(hostOverride);
    const { ui, theme, state, api } = host;
    const [stage, setStage] = useState(initialStage);
    const [boardResp, setBoardResp] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [refreshTick, setRefreshTick] = useState(0);
    const loadBoard = useCallback(() => {
        setRefreshTick((t) => t + 1);
    }, []);
    useEffect(() => {
        const controller = new AbortController();
        setLoading(true);
        setError(null);
        api.workItems
            .getBoard(spaceId != null ? { spaceId } : {}, { signal: controller.signal })
            .then((res) => setBoardResp(res))
            .catch((err) => {
            if (!controller.signal.aborted) {
                setError(err instanceof Error ? err.message : "Could not load issues board");
            }
        })
            .finally(() => {
            if (!controller.signal.aborted)
                setLoading(false);
        });
        return () => controller.abort();
    }, [api, spaceId, refreshTick]);
    const mirrorThreads = useMemo(() => (host.mirror ? host.mirror.listThreads(host.serverId ?? "default") : []), [host.mirror, host.serverId, refreshTick]);
    const projected = useMemo(() => {
        if (boardResp) {
            return {
                spaceId: boardResp.spaceId ?? spaceId,
                doneWindowDays: boardResp.doneWindowDays,
                needsYou: boardResp.needsYou,
                columns: boardResp.columns,
                olderDone: [],
                olderDoneCount: boardResp.olderDoneCount,
                canceled: [],
                canceledCount: boardResp.canceledCount,
            };
        }
        return projectIssuesBoard(mirrorThreads, spaceId != null ? { spaceId } : {});
    }, [boardResp, mirrorThreads, spaceId]);
    const metaIndex = useMemo(() => buildWorkItemMetaIndex({
        threads: mirrorThreads,
        issues: state?.issues ?? null,
        rooms: state?.rooms ?? null,
    }), [mirrorThreads, state?.issues, state?.rooms]);
    const counts = useMemo(() => computePr5BoardCounts(projected), [projected]);
    const { cardsByStage, needsBannerItems } = useMemo(() => {
        const mapStage = (items) => items.map((item) => {
            const meta = metaIndex.byThreadId.get(item.threadId) ?? metaIndex.byKey.get(item.key.toLowerCase());
            return projectPr5BoardCard(item, meta);
        });
        const byStage = {
            todo: mapStage(projected.columns.todo),
            working: mapStage(projected.columns.working),
            in_review: mapStage(projected.columns.inReview),
            done: mapStage(projected.columns.done),
        };
        const banner = [];
        for (const st of PR5_BOARD_STAGES) {
            for (const card of byStage[st]) {
                if (card.needsBannerItem)
                    banner.push(card.needsBannerItem);
            }
        }
        return { cardsByStage: byStage, needsBannerItems: banner };
    }, [projected, metaIndex]);
    const stageCounts = {
        todo: counts.todo,
        working: counts.working,
        in_review: counts.inReview,
        done: counts.done,
    };
    const cards = cardsByStage[stage];
    const handleOpenIssue = (threadId, key, title) => {
        if (onOpenIssue) {
            onOpenIssue(threadId, key, title);
            return;
        }
        if (host.onOpenIssue) {
            host.onOpenIssue(threadId, key, title, spaceId, roomId);
            return;
        }
        openTasksMobileRoute(host, TASKS_MOBILE_ROUTE_IDS.issueDetail, {
            threadId,
            key,
            title,
            spaceId,
            hostRoomId: roomId,
        });
    };
    const handleOpenOlder = () => {
        if (onOpenOlderIssues) {
            onOpenOlderIssues();
            return;
        }
        if (host.onOpenOlderIssues) {
            host.onOpenOlderIssues(spaceId, roomId);
            return;
        }
        openTasksMobileRoute(host, TASKS_MOBILE_ROUTE_IDS.olderIssues, { spaceId, hostRoomId: roomId });
    };
    return (_jsxs(ui.ScrollView, { testID: "mobile-issues-board", style: { flex: 1, backgroundColor: theme.colors.background }, contentContainerStyle: {
            paddingTop: topInset + theme.spacing.sm,
            paddingBottom: bottomInset + theme.spacing.xl,
            paddingHorizontal: theme.spacing.md,
            gap: theme.spacing.sm,
        }, children: [needsBannerItems.length > 0 ? (_jsxs(ui.View, { testID: "mobile-issues-needs-banner", style: {
                    borderWidth: 1,
                    borderRadius: theme.radius.lg,
                    paddingTop: 12,
                    paddingBottom: 6,
                    paddingHorizontal: 15,
                    backgroundColor: theme.warm.sunFill,
                    borderColor: theme.warm.sunLine,
                }, children: [_jsx(ui.Text, { style: { fontSize: 13, fontWeight: "600", color: theme.warm.waitingInk, marginBottom: 4 }, children: `${needsBannerItems.length} need${needsBannerItems.length === 1 ? "s" : ""} you` }), needsBannerItems.map((item) => (_jsxs(ui.Pressable, { testID: `mobile-needs-item-${item.threadId}`, accessibilityRole: "button", accessibilityLabel: `${item.questionTitle}, ${item.issueTitle}`, onPress: () => handleOpenIssue(item.threadId, item.key, item.issueTitle), style: ({ pressed }) => ({
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 10,
                            paddingVertical: 8,
                            opacity: pressed ? 0.7 : 1,
                        }), children: [_jsxs(ui.View, { style: { flex: 1, minWidth: 0 }, children: [_jsx(ui.Text, { numberOfLines: 2, style: { fontSize: 15, lineHeight: 19, fontWeight: "600", color: theme.colors.text }, children: item.questionTitle }), _jsx(ui.Text, { numberOfLines: 1, style: { fontSize: 13, lineHeight: 18, color: theme.colors.textSecondary }, children: item.issueTitle })] }), _jsx(ui.Icon, { name: "chevron-forward", size: 16, color: theme.colors.textTertiary })] }, item.threadId)))] })) : null, _jsx(ui.View, { accessibilityRole: "tablist", testID: "mobile-issues-stage-tabs", style: {
                    flexDirection: "row",
                    borderRadius: theme.radius.pill,
                    padding: 3,
                    backgroundColor: theme.colors.surfaceL3,
                }, children: PR5_BOARD_STAGES.map((st) => {
                    const active = stage === st;
                    return (_jsx(ui.Pressable, { testID: `mobile-issues-stage-tab-${st}`, accessibilityRole: "tab", accessibilityState: { selected: active }, onPress: () => setStage(st), style: {
                            flex: 1,
                            height: 36,
                            borderRadius: theme.radius.pill,
                            alignItems: "center",
                            justifyContent: "center",
                            paddingHorizontal: 4,
                            backgroundColor: active ? theme.colors.background : "transparent",
                        }, children: _jsx(ui.Text, { numberOfLines: 1, style: {
                                fontSize: 12,
                                fontWeight: active ? "600" : "500",
                                color: active ? theme.colors.text : theme.colors.textSecondary,
                            }, children: `${PR5_STAGE_LABELS[st]} ${stageCounts[st]}` }) }, st));
                }) }), error && !boardResp ? (_jsxs(ui.View, { style: { gap: theme.spacing.sm, paddingVertical: theme.spacing.md }, children: [_jsx(ui.Text, { variant: "footnote", tone: "danger", children: error }), _jsx(ui.Button, { label: "Retry", variant: "secondary", onPress: loadBoard })] })) : loading && !boardResp ? (_jsx(ui.Text, { tone: "secondary", style: { paddingVertical: theme.spacing.md }, children: "Loading issues\u2026" })) : cards.length === 0 ? (_jsx(ui.Text, { testID: `mobile-issues-empty-${stage}`, tone: "secondary", style: { paddingVertical: theme.spacing.md }, children: PR5_EMPTY_STAGE_COPY[stage] })) : (cards.map((card) => (_jsxs(ui.Pressable, { testID: `mobile-issue-card-${card.threadId}`, accessibilityRole: "button", accessibilityLabel: `${card.title}. ${card.statusText}`, onPress: () => handleOpenIssue(card.threadId, card.key, card.title), style: ({ pressed }) => ({
                    borderWidth: 1,
                    borderRadius: theme.radius.lg,
                    paddingVertical: 14,
                    paddingHorizontal: 15,
                    gap: 6,
                    backgroundColor: card.isAmberCard ? theme.warm.sunFill : theme.colors.surface,
                    borderColor: card.isAmberCard ? theme.warm.sunLine : theme.colors.borderDefault,
                    opacity: pressed ? 0.72 : 1,
                }), children: [_jsx(ui.Text, { style: { fontSize: 15, lineHeight: 20, fontWeight: "600", color: theme.colors.text }, children: card.title }), _jsxs(ui.View, { style: { flexDirection: "row", alignItems: "flex-start", gap: 7 }, children: [!card.isNeedsYou ? _jsx(WorkItemGlyphBadge, { ui: ui, state: card.glyph, size: 16 }) : null, _jsx(ui.Text, { numberOfLines: card.wrapStatusLine ? 2 : 1, style: {
                                    flex: 1,
                                    fontSize: 14,
                                    lineHeight: 19,
                                    fontWeight: card.isNeedsYou || card.isFailed ? "600" : "400",
                                    color: card.isNeedsYou ? theme.warm.waitingInk : card.isFailed ? theme.colors.danger : theme.colors.textSecondary,
                                }, children: card.statusText })] }), _jsxs(ui.View, { style: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 4, gap: 8 }, children: [_jsx(ui.View, { style: { flexDirection: "row", alignItems: "center", gap: 7, flexShrink: 1, minWidth: 0 }, children: card.lead ? (_jsxs(_Fragment, { children: [ui.TeammateAvatar ? (_jsx(ui.TeammateAvatar, { name: card.lead.displayName, role: card.lead.agentId ?? "lead", size: 24 })) : (_jsx(ui.Icon, { name: "person-circle-outline", size: 20, color: theme.colors.textSecondary })), _jsx(ui.Text, { numberOfLines: 1, style: { fontSize: 13, fontWeight: "600", color: theme.colors.text }, children: card.lead.displayName }), card.visibleHelpers.length > 0 ? (_jsx(ui.Text, { style: { fontSize: 12, color: theme.colors.textTertiary }, children: `+${card.visibleHelpers.length + card.extraHelperCount}` })) : null] })) : (_jsxs(_Fragment, { children: [_jsx(WorkItemGlyphBadge, { ui: ui, state: "q", size: 18 }), _jsx(ui.Text, { style: { fontSize: 13, fontWeight: "600", color: theme.colors.textSecondary }, children: "No lead yet" })] })) }), _jsx(ui.Text, { testID: `mobile-issue-card-corner-${card.threadId}`, style: {
                                    fontSize: 12,
                                    fontWeight: "500",
                                    color: card.isRegressionCorner || card.isBuildCorner ? theme.colors.textSecondary : theme.colors.textTertiary,
                                }, children: card.cornerLabel })] })] }, card.threadId)))), stage === "done" ? (_jsxs(ui.Pressable, { testID: "mobile-issues-find-older", accessibilityRole: "button", accessibilityLabel: "Find older or cancelled", onPress: handleOpenOlder, style: ({ pressed }) => ({
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 7,
                    height: 44,
                    marginTop: 4,
                    opacity: pressed ? 0.7 : 1,
                }), children: [_jsx(ui.Icon, { name: "search-outline", size: 16, color: theme.colors.textTertiary }), _jsx(ui.Text, { style: { fontSize: 13, fontWeight: "500", color: theme.colors.textTertiary }, children: "Find older or cancelled" })] })) : null] }));
}
/** Standalone Mobile Issues Board screen wrapping [`IssuesBoardView`]. */
export function IssuesBoardScreen({ host: hostOverride, spaceId = null, roomId, initialStage }) {
    const host = useTasksMobileHost(hostOverride);
    return (_jsx(host.ui.Screen, { testID: "mobile-issues-board-screen", padded: false, children: _jsx(IssuesBoardView, { host: hostOverride, spaceId: spaceId, roomId: roomId, initialStage: initialStage }) }));
}
/** Search screen for older Done (> 14 days), cancelled, and historical issues. */
export function OlderIssuesScreen({ host: hostOverride, spaceId = null, hostRoomId }) {
    const host = useTasksMobileHost(hostOverride);
    const { ui, theme, state } = host;
    const [query, setQuery] = useState("");
    const mirrorThreads = useMemo(() => (host.mirror ? host.mirror.listThreads(host.serverId ?? "default") : []), [host.mirror, host.serverId]);
    const rows = useMemo(() => {
        const hits = findWorkItems(mirrorThreads, {
            ...(spaceId != null ? { spaceId } : {}),
            ...(query.trim() ? { query: query.trim() } : {}),
        });
        if (hits.length > 0) {
            return projectPr5OlderIssues(hits, { query });
        }
        return projectLegacyOlderIssuesFallback(state?.issues ?? [], { spaceId, query });
    }, [mirrorThreads, state?.issues, spaceId, query]);
    return (_jsx(ui.Screen, { testID: "mobile-older-issues-screen", scroll: true, children: _jsxs(ui.View, { style: { gap: theme.spacing.md }, children: [_jsx(ui.TextInput, { testID: "mobile-older-issues-search", value: query, onChangeText: setQuery, placeholder: "Search older or cancelled issues\u2026", placeholderTextColor: theme.colors.textTertiary, accessibilityLabel: "Search issues", returnKeyType: "search", autoCorrect: false, autoCapitalize: "none", style: {
                        fontSize: 15,
                        paddingHorizontal: 14,
                        paddingVertical: 10,
                        borderRadius: theme.radius.pill,
                        borderWidth: 1,
                        borderColor: theme.colors.borderDefault,
                        backgroundColor: theme.colors.surfaceL2,
                        color: theme.colors.text,
                    } }), rows.length === 0 ? (_jsx(ui.Text, { tone: "secondary", children: query.trim() ? "No matching issues." : "No older or cancelled issues." })) : (_jsx(ui.Section, { title: query.trim() ? "Matches" : "Older & cancelled", count: rows.length, children: rows.map((row) => (_jsx(ui.ListRow, { testID: `mobile-older-issue-row-${row.threadId}`, title: row.title, subtitle: `${row.key} · ${row.subtitle}`, trailing: _jsx(WorkItemGlyphBadge, { ui: ui, state: row.glyph, size: 16 }), onPress: () => {
                            if (host.onOpenIssue) {
                                host.onOpenIssue(row.threadId, row.key, row.title, spaceId, hostRoomId);
                                return;
                            }
                            openTasksMobileRoute(host, TASKS_MOBILE_ROUTE_IDS.issueDetail, {
                                threadId: row.threadId,
                                key: row.key,
                                title: row.title,
                                spaceId,
                                hostRoomId,
                            });
                        } }, row.threadId))) }))] }) }));
}
export default IssuesBoardScreen;
