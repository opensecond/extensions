import { useCallback, useEffect, useMemo, useState } from "react";
import type { IssuesBoardResponse, WorkItemSummary } from "@opensecond/api-types";
import {
  PR5_BOARD_STAGES,
  PR5_EMPTY_STAGE_COPY,
  PR5_STAGE_LABELS,
  buildWorkItemMetaIndex,
  computePr5BoardCounts,
  findWorkItems,
  projectIssuesBoard,
  projectLegacyOlderIssuesFallback,
  projectPr5BoardCard,
  projectPr5OlderIssues,
  type Pr5BoardCardView,
  type Pr5BoardStage,
  type Pr5GlyphKind,
  type Pr5NeedsBannerItem,
} from "../../work-items.js";
import {
  TASKS_MOBILE_ROUTE_IDS,
  openTasksMobileRoute,
  resolveTasksMobileTheme,
  useTasksMobileHost,
  type ResolvedTasksMobileTheme,
  type TasksMobileHostBridge,
  type TasksMobileUiKit,
} from "../host.js";

/** Maps a PR 5 work-item glyph kind to an icon name + semantic color. */
export function WorkItemGlyphBadge({
  ui,
  state,
  size = 16,
}: {
  readonly ui: TasksMobileUiKit;
  readonly state: Pr5GlyphKind;
  readonly size?: number;
}) {
  const theme: ResolvedTasksMobileTheme = resolveTasksMobileTheme(ui.theme);
  const map: Readonly<Record<Pr5GlyphKind, { readonly icon: string; readonly color: string }>> = {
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
  return <ui.Icon name={spec.icon} size={size} color={spec.color} />;
}

/** Props for the embeddable [`IssuesBoardView`] (used both standalone and inside `# issues` via `roomViewOverrides`). */
export interface IssuesBoardViewProps {
  readonly host?: TasksMobileHostBridge;
  readonly roomId?: number;
  readonly spaceId?: number | null;
  readonly topInset?: number;
  readonly bottomInset?: number;
  readonly initialStage?: Pr5BoardStage;
  readonly onOpenIssue?: (threadId: number, key: string, title: string) => void;
  readonly onOpenOlderIssues?: () => void;
}

/**
 * Mobile Issues Board view powered by `../work-items.js`:
 * - Top amber "N need(s) you" banner when items await owner decisions or acceptance
 * - 4-stage segmented bar (`To do`, `Working`, `In review`, `Done`, real live counts, no Backlog)
 * - Finish-line issue cards with lead/helpers & status glyphs
 * - Ends `Done` with "Find older or cancelled"
 */
export function IssuesBoardView({
  host: hostOverride,
  roomId,
  spaceId = null,
  topInset = 0,
  bottomInset = 0,
  initialStage = "working",
  onOpenIssue,
  onOpenOlderIssues,
}: IssuesBoardViewProps) {
  const host = useTasksMobileHost(hostOverride);
  const { ui, theme, state, api } = host;

  const [stage, setStage] = useState<Pr5BoardStage>(initialStage);
  const [boardResp, setBoardResp] = useState<IssuesBoardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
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
      .catch((err: unknown) => {
        if (!controller.signal.aborted) {
          setError(err instanceof Error ? err.message : "Could not load issues board");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [api, spaceId, refreshTick]);

  const mirrorThreads = useMemo(
    () => (host.mirror ? host.mirror.listThreads(host.serverId ?? "default") : []),
    [host.mirror, host.serverId, refreshTick],
  );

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

  const metaIndex = useMemo(
    () =>
      buildWorkItemMetaIndex({
        threads: mirrorThreads,
        issues: state?.issues ?? null,
        rooms: state?.rooms ?? null,
      }),
    [mirrorThreads, state?.issues, state?.rooms],
  );

  const counts = useMemo(() => computePr5BoardCounts(projected), [projected]);

  const { cardsByStage, needsBannerItems } = useMemo(() => {
    const mapStage = (items: readonly WorkItemSummary[]): Pr5BoardCardView[] =>
      items.map((item) => {
        const meta = metaIndex.byThreadId.get(item.threadId) ?? metaIndex.byKey.get(item.key.toLowerCase());
        return projectPr5BoardCard(item, meta);
      });

    const byStage: Record<Pr5BoardStage, Pr5BoardCardView[]> = {
      todo: mapStage(projected.columns.todo),
      working: mapStage(projected.columns.working),
      in_review: mapStage(projected.columns.inReview),
      done: mapStage(projected.columns.done),
    };

    const banner: Pr5NeedsBannerItem[] = [];
    for (const st of PR5_BOARD_STAGES) {
      for (const card of byStage[st]) {
        if (card.needsBannerItem) banner.push(card.needsBannerItem);
      }
    }
    return { cardsByStage: byStage, needsBannerItems: banner };
  }, [projected, metaIndex]);

  const stageCounts: Record<Pr5BoardStage, number> = {
    todo: counts.todo,
    working: counts.working,
    in_review: counts.inReview,
    done: counts.done,
  };
  const cards = cardsByStage[stage];

  const handleOpenIssue = (threadId: number, key: string, title: string): void => {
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

  const handleOpenOlder = (): void => {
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

  return (
    <ui.ScrollView
      testID="mobile-issues-board"
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      contentContainerStyle={{
        paddingTop: topInset + theme.spacing.sm,
        paddingBottom: bottomInset + theme.spacing.xl,
        paddingHorizontal: theme.spacing.md,
        gap: theme.spacing.sm,
      }}
    >
      {needsBannerItems.length > 0 ? (
        <ui.View
          testID="mobile-issues-needs-banner"
          style={{
            borderWidth: 1,
            borderRadius: theme.radius.lg,
            paddingTop: 12,
            paddingBottom: 6,
            paddingHorizontal: 15,
            backgroundColor: theme.warm.sunFill,
            borderColor: theme.warm.sunLine,
          }}
        >
          <ui.Text style={{ fontSize: 13, fontWeight: "600", color: theme.warm.waitingInk, marginBottom: 4 }}>
            {`${needsBannerItems.length} need${needsBannerItems.length === 1 ? "s" : ""} you`}
          </ui.Text>
          {needsBannerItems.map((item) => (
            <ui.Pressable
              key={item.threadId}
              testID={`mobile-needs-item-${item.threadId}`}
              accessibilityRole="button"
              accessibilityLabel={`${item.questionTitle}, ${item.issueTitle}`}
              onPress={() => handleOpenIssue(item.threadId, item.key, item.issueTitle)}
              style={({ pressed }) => ({
                flexDirection: "row",
                alignItems: "center",
                gap: 10,
                paddingVertical: 8,
                opacity: pressed ? 0.7 : 1,
              })}
            >
              <ui.View style={{ flex: 1, minWidth: 0 }}>
                <ui.Text numberOfLines={2} style={{ fontSize: 15, lineHeight: 19, fontWeight: "600", color: theme.colors.text }}>
                  {item.questionTitle}
                </ui.Text>
                <ui.Text numberOfLines={1} style={{ fontSize: 13, lineHeight: 18, color: theme.colors.textSecondary }}>
                  {item.issueTitle}
                </ui.Text>
              </ui.View>
              <ui.Icon name="chevron-forward" size={16} color={theme.colors.textTertiary} />
            </ui.Pressable>
          ))}
        </ui.View>
      ) : null}

      {/* 4-stage pill segmented control (NO Backlog, real live counts) */}
      <ui.View
        accessibilityRole="tablist"
        testID="mobile-issues-stage-tabs"
        style={{
          flexDirection: "row",
          borderRadius: theme.radius.pill,
          padding: 3,
          backgroundColor: theme.colors.surfaceL3,
        }}
      >
        {PR5_BOARD_STAGES.map((st) => {
          const active = stage === st;
          return (
            <ui.Pressable
              key={st}
              testID={`mobile-issues-stage-tab-${st}`}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => setStage(st)}
              style={{
                flex: 1,
                height: 36,
                borderRadius: theme.radius.pill,
                alignItems: "center",
                justifyContent: "center",
                paddingHorizontal: 4,
                backgroundColor: active ? theme.colors.background : "transparent",
              }}
            >
              <ui.Text
                numberOfLines={1}
                style={{
                  fontSize: 12,
                  fontWeight: active ? "600" : "500",
                  color: active ? theme.colors.text : theme.colors.textSecondary,
                }}
              >
                {`${PR5_STAGE_LABELS[st]} ${stageCounts[st]}`}
              </ui.Text>
            </ui.Pressable>
          );
        })}
      </ui.View>

      {error && !boardResp ? (
        <ui.View style={{ gap: theme.spacing.sm, paddingVertical: theme.spacing.md }}>
          <ui.Text variant="footnote" tone="danger">
            {error}
          </ui.Text>
          <ui.Button label="Retry" variant="secondary" onPress={loadBoard} />
        </ui.View>
      ) : loading && !boardResp ? (
        <ui.Text tone="secondary" style={{ paddingVertical: theme.spacing.md }}>
          Loading issues…
        </ui.Text>
      ) : cards.length === 0 ? (
        <ui.Text testID={`mobile-issues-empty-${stage}`} tone="secondary" style={{ paddingVertical: theme.spacing.md }}>
          {PR5_EMPTY_STAGE_COPY[stage]}
        </ui.Text>
      ) : (
        cards.map((card) => (
          <ui.Pressable
            key={card.threadId}
            testID={`mobile-issue-card-${card.threadId}`}
            accessibilityRole="button"
            accessibilityLabel={`${card.title}. ${card.statusText}`}
            onPress={() => handleOpenIssue(card.threadId, card.key, card.title)}
            style={({ pressed }) => ({
              borderWidth: 1,
              borderRadius: theme.radius.lg,
              paddingVertical: 14,
              paddingHorizontal: 15,
              gap: 6,
              backgroundColor: card.isAmberCard ? theme.warm.sunFill : theme.colors.surface,
              borderColor: card.isAmberCard ? theme.warm.sunLine : theme.colors.borderDefault,
              opacity: pressed ? 0.72 : 1,
            })}
          >
            <ui.Text style={{ fontSize: 15, lineHeight: 20, fontWeight: "600", color: theme.colors.text }}>{card.title}</ui.Text>

            <ui.View style={{ flexDirection: "row", alignItems: "flex-start", gap: 7 }}>
              {!card.isNeedsYou ? <WorkItemGlyphBadge ui={ui} state={card.glyph} size={16} /> : null}
              <ui.Text
                numberOfLines={card.wrapStatusLine ? 2 : 1}
                style={{
                  flex: 1,
                  fontSize: 14,
                  lineHeight: 19,
                  fontWeight: card.isNeedsYou || card.isFailed ? "600" : "400",
                  color: card.isNeedsYou ? theme.warm.waitingInk : card.isFailed ? theme.colors.danger : theme.colors.textSecondary,
                }}
              >
                {card.statusText}
              </ui.Text>
            </ui.View>

            <ui.View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 4, gap: 8 }}>
              <ui.View style={{ flexDirection: "row", alignItems: "center", gap: 7, flexShrink: 1, minWidth: 0 }}>
                {card.lead ? (
                  <>
                    {ui.TeammateAvatar ? (
                      <ui.TeammateAvatar name={card.lead.displayName} role={card.lead.agentId ?? "lead"} size={24} />
                    ) : (
                      <ui.Icon name="person-circle-outline" size={20} color={theme.colors.textSecondary} />
                    )}
                    <ui.Text numberOfLines={1} style={{ fontSize: 13, fontWeight: "600", color: theme.colors.text }}>
                      {card.lead.displayName}
                    </ui.Text>
                    {card.visibleHelpers.length > 0 ? (
                      <ui.Text style={{ fontSize: 12, color: theme.colors.textTertiary }}>
                        {`+${card.visibleHelpers.length + card.extraHelperCount}`}
                      </ui.Text>
                    ) : null}
                  </>
                ) : (
                  <>
                    <WorkItemGlyphBadge ui={ui} state="q" size={18} />
                    <ui.Text style={{ fontSize: 13, fontWeight: "600", color: theme.colors.textSecondary }}>No lead yet</ui.Text>
                  </>
                )}
              </ui.View>
              <ui.Text
                testID={`mobile-issue-card-corner-${card.threadId}`}
                style={{
                  fontSize: 12,
                  fontWeight: "500",
                  color: card.isRegressionCorner || card.isBuildCorner ? theme.colors.textSecondary : theme.colors.textTertiary,
                }}
              >
                {card.cornerLabel}
              </ui.Text>
            </ui.View>
          </ui.Pressable>
        ))
      )}

      {stage === "done" ? (
        <ui.Pressable
          testID="mobile-issues-find-older"
          accessibilityRole="button"
          accessibilityLabel="Find older or cancelled"
          onPress={handleOpenOlder}
          style={({ pressed }) => ({
            flexDirection: "row",
            alignItems: "center",
            gap: 7,
            height: 44,
            marginTop: 4,
            opacity: pressed ? 0.7 : 1,
          })}
        >
          <ui.Icon name="search-outline" size={16} color={theme.colors.textTertiary} />
          <ui.Text style={{ fontSize: 13, fontWeight: "500", color: theme.colors.textTertiary }}>Find older or cancelled</ui.Text>
        </ui.Pressable>
      ) : null}
    </ui.ScrollView>
  );
}

/** Props for standalone [`IssuesBoardScreen`]. */
export interface IssuesBoardScreenProps {
  readonly host?: TasksMobileHostBridge;
  readonly spaceId?: number | null;
  readonly roomId?: number;
  readonly initialStage?: Pr5BoardStage;
}

/** Standalone Mobile Issues Board screen wrapping [`IssuesBoardView`]. */
export function IssuesBoardScreen({ host: hostOverride, spaceId = null, roomId, initialStage }: IssuesBoardScreenProps) {
  const host = useTasksMobileHost(hostOverride);
  return (
    <host.ui.Screen testID="mobile-issues-board-screen" padded={false}>
      <IssuesBoardView host={hostOverride} spaceId={spaceId} roomId={roomId} initialStage={initialStage} />
    </host.ui.Screen>
  );
}

/** Props for [`OlderIssuesScreen`]. */
export interface OlderIssuesScreenProps {
  readonly host?: TasksMobileHostBridge;
  readonly spaceId?: number | null;
  readonly hostRoomId?: number;
}

/** Search screen for older Done (> 14 days), cancelled, and historical issues. */
export function OlderIssuesScreen({ host: hostOverride, spaceId = null, hostRoomId }: OlderIssuesScreenProps) {
  const host = useTasksMobileHost(hostOverride);
  const { ui, theme, state } = host;
  const [query, setQuery] = useState("");

  const mirrorThreads = useMemo(
    () => (host.mirror ? host.mirror.listThreads(host.serverId ?? "default") : []),
    [host.mirror, host.serverId],
  );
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

  return (
    <ui.Screen testID="mobile-older-issues-screen" scroll>
      <ui.View style={{ gap: theme.spacing.md }}>
        <ui.TextInput
          testID="mobile-older-issues-search"
          value={query}
          onChangeText={setQuery}
          placeholder="Search older or cancelled issues…"
          placeholderTextColor={theme.colors.textTertiary}
          accessibilityLabel="Search issues"
          returnKeyType="search"
          autoCorrect={false}
          autoCapitalize="none"
          style={{
            fontSize: 15,
            paddingHorizontal: 14,
            paddingVertical: 10,
            borderRadius: theme.radius.pill,
            borderWidth: 1,
            borderColor: theme.colors.borderDefault,
            backgroundColor: theme.colors.surfaceL2,
            color: theme.colors.text,
          }}
        />

        {rows.length === 0 ? (
          <ui.Text tone="secondary">{query.trim() ? "No matching issues." : "No older or cancelled issues."}</ui.Text>
        ) : (
          <ui.Section title={query.trim() ? "Matches" : "Older & cancelled"} count={rows.length}>
            {rows.map((row) => (
              <ui.ListRow
                key={row.threadId}
                testID={`mobile-older-issue-row-${row.threadId}`}
                title={row.title}
                subtitle={`${row.key} · ${row.subtitle}`}
                trailing={<WorkItemGlyphBadge ui={ui} state={row.glyph} size={16} />}
                onPress={() => {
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
                }}
              />
            ))}
          </ui.Section>
        )}
      </ui.View>
    </ui.Screen>
  );
}

export default IssuesBoardScreen;
