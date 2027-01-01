import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import type { IssuesBoardResponse, ThreadSummary } from "@opensecond/api-types";
import { RADII, SPACING, TYPOGRAPHY } from "@opensecond/design-tokens";
import {
  DEFAULT_DONE_WINDOW_DAYS,
  PR5_BOARD_STAGES,
  PR5_EMPTY_STAGE_COPY,
  PR5_STAGE_LABELS,
  buildWorkItemMetaIndex,
  computePr5BoardCounts,
  projectIssuesBoard,
  projectPr5BoardCard,
  type Pr5BoardCardView,
} from "../../work-items.js";
import { useTasksDesktopHost, type TasksDesktopHostBridge } from "../host.js";
import { AvatarBadge, IssueEmblem, TasksDesktopIcon, WorkItemGlyph } from "../icons.js";
import { DesktopButton, DesktopModal, DesktopSegmentedControl } from "../primitives.js";
import { DESKTOP_INPUT_STYLE, DESKTOP_PAGE_STYLE, DESKTOP_TEXTAREA_STYLE, TASKS_TOKENS } from "../theme.js";
import { IssueDetailPanel } from "./IssueDetailPanel.js";
import { OlderIssuesPanel } from "./OlderIssuesPanel.js";

export interface IssuesBoardViewProps {
  readonly roomId?: number;
  readonly spaceId?: number | null;
  readonly showHeader?: boolean;
  readonly mode?: "board" | "chat";
  readonly onChangeMode?: (nextMode: "board" | "chat") => void;
  readonly host?: TasksDesktopHostBridge;
}

type BoardPanelState = null | { readonly kind: "issue"; readonly threadId: number } | { readonly kind: "older" };

function IssueBoardCard({
  card,
  selected,
  onSelect,
}: {
  readonly card: Pr5BoardCardView;
  readonly selected: boolean;
  readonly onSelect: (threadId: number) => void;
}) {
  return (
    <button
      type="button"
      data-testid={`issue-board-card-${card.threadId}`}
      data-stage={card.stage}
      data-key={card.key}
      onClick={() => onSelect(card.threadId)}
      style={{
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
      }}
    >
      <div style={{ marginBottom: 6, fontSize: TYPOGRAPHY.body.fontSize, fontWeight: 600, color: TASKS_TOKENS.text }}>{card.title}</div>

      <div
        style={{
          display: "flex",
          alignItems: "flex-start",
          gap: 6,
          fontSize: TYPOGRAPHY.caption.fontSize,
          fontWeight: card.isNeedsYou || card.isFailed ? 600 : 400,
          color: card.isNeedsYou ? TASKS_TOKENS.sunText : card.isFailed ? TASKS_TOKENS.danger : TASKS_TOKENS.textMuted,
        }}
      >
        {!card.isNeedsYou ? <WorkItemGlyph state={card.glyph} size={15} style={{ marginTop: 2 }} /> : null}
        <span style={{ flex: 1, minWidth: 0 }}>{card.statusText}</span>
      </div>

      <div style={{ marginTop: 10, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        {card.lead ? (
          <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
            <AvatarBadge name={card.lead.displayName} seed={card.lead.agentId ?? card.lead.displayName} size={24} />
            <span
              style={{
                fontSize: TYPOGRAPHY.caption.fontSize,
                fontWeight: 600,
                color: TASKS_TOKENS.text,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {card.lead.displayName}
            </span>
            {card.visibleHelpers.length > 0 ? (
              <span style={{ display: "inline-flex", alignItems: "center" }}>
                {card.visibleHelpers.map((helper, idx) => (
                  <span key={helper.id} style={{ marginLeft: idx > 0 ? -5 : 0 }}>
                    <AvatarBadge name={helper.displayName} seed={helper.agentId ?? helper.displayName} size={18} />
                  </span>
                ))}
              </span>
            ) : null}
            {card.extraHelperCount > 0 ? (
              <span style={{ fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textFaint }}>+{card.extraHelperCount}</span>
            ) : null}
          </div>
        ) : (
          <div
            style={{ display: "flex", alignItems: "center", gap: 6, fontSize: TYPOGRAPHY.caption.fontSize, color: TASKS_TOKENS.textMuted }}
          >
            <WorkItemGlyph state="q" size={18} />
            <span>No lead yet</span>
          </div>
        )}

        <span
          data-testid={`issue-card-corner-${card.threadId}`}
          style={{
            flexShrink: 0,
            fontSize: TYPOGRAPHY.micro.fontSize,
            fontWeight: 600,
            color: card.isRegressionCorner || card.isBuildCorner ? TASKS_TOKENS.textMuted : TASKS_TOKENS.textFaint,
          }}
        >
          {card.cornerLabel}
        </span>
      </div>
    </button>
  );
}

/**
 * Full 4-column Issues Kanban Board (`To do`, `Working`, `In review`, `Done`) powered by
 * `projectIssuesBoard`, `projectPr5BoardCard`, `computePr5BoardCounts`, and `PR5_BOARD_STAGES`.
 * Usable both as a standalone route and inside `# issues` via `roomViewOverrides`.
 */
export function IssuesBoardView({
  roomId,
  spaceId: spaceIdProp,
  showHeader = true,
  mode,
  onChangeMode,
  host: hostProp,
}: IssuesBoardViewProps) {
  const { api, ui, state, actions, isPreview } = useTasksDesktopHost(hostProp);
  const activeSpaceId = spaceIdProp !== undefined ? spaceIdProp : (state.activeSpaceId ?? null);
  const effectiveRoomId = roomId ?? state.activeRoomId ?? 1;

  const [panel, setPanel] = useState<BoardPanelState>(null);
  const [boardRevision, setBoardRevision] = useState(0);
  const [boardRes, setBoardRes] = useState<IssuesBoardResponse | null>(null);
  const [threads, setThreads] = useState<readonly ThreadSummary[]>([]);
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
          : Promise.resolve({ threads: [] as ThreadSummary[] }),
      ]);
      if (seqRef.current !== reqSeq) return;
      setBoardRes(board);
      setThreads(threadList.threads ?? []);
    } catch {
      // Keep local fallback projection.
    } finally {
      if (seqRef.current === reqSeq) setLoading(false);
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

  const metaIndex = useMemo(
    () => buildWorkItemMetaIndex({ threads, issues: state.issues, rooms: state.rooms }),
    [state.issues, state.rooms, threads],
  );

  const cardsByStage = useMemo(() => {
    const mapStage = (items: typeof projectedBoard.columns.todo) =>
      items.map((item) => {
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

  const handleReportSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const title = reportTitle.trim();
    if (!title || reporting) return;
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
    } catch (err) {
      ui.notify({ title: "Could not report issue", body: err instanceof Error ? err.message : undefined, tone: "danger" });
    } finally {
      setReporting(false);
    }
  };

  const selectedThreadId = panel?.kind === "issue" ? panel.threadId : null;

  return (
    <div data-testid="issues-board-view" style={DESKTOP_PAGE_STYLE}>
      {showHeader ? (
        <header
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: SPACING.md,
            padding: `${SPACING.sm}px ${SPACING.lg}px`,
            borderBottom: `1px solid ${TASKS_TOKENS.borderLight}`,
            flexShrink: 0,
            flexWrap: "wrap",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <IssueEmblem size={20} />
            <div>
              <div style={{ fontSize: TYPOGRAPHY.title.fontSize, fontWeight: 700, color: TASKS_TOKENS.text }}>Issues</div>
              <div style={{ fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textMuted }}>
                {counts.openTotal} open{counts.needsYouCount > 0 ? ` · ${counts.needsYouCount} needs you` : ""}
              </div>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            {mode && onChangeMode ? (
              <DesktopSegmentedControl<"chat" | "board">
                ariaLabel="Issues room mode"
                testId="issues-room-mode"
                value={mode}
                onChange={onChangeMode}
                options={[
                  { value: "chat", label: "Chat" },
                  { value: "board", label: "Board" },
                ]}
              />
            ) : null}
            <DesktopButton variant="secondary" icon="search" onClick={() => setPanel({ kind: "older" })}>
              Older
            </DesktopButton>
            <DesktopButton variant="primary" icon="plus" testId="issues-report-btn" onClick={() => setReportOpen(true)}>
              Report issue
            </DesktopButton>
          </div>
        </header>
      ) : null}

      <div style={{ position: "relative", display: "flex", flex: 1, minHeight: 0, overflow: "hidden" }}>
        <div style={{ flex: 1, minHeight: 0, overflow: "auto", padding: SPACING.lg }}>
          {loading && !boardRes && threads.length === 0 ? (
            <div style={{ padding: 12, color: TASKS_TOKENS.textFaint }}>Loading board…</div>
          ) : (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(4, minmax(240px, 1fr))",
                gap: SPACING.md,
                alignItems: "start",
              }}
            >
              {PR5_BOARD_STAGES.map((stage) => {
                const cards = cardsByStage[stage];
                return (
                  <section
                    key={stage}
                    data-testid={`issues-column-${stage}`}
                    aria-label={PR5_STAGE_LABELS[stage]}
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 10,
                      padding: 12,
                      borderRadius: RADII.lg,
                      backgroundColor: TASKS_TOKENS.bgSecondary,
                      border: `1px solid ${TASKS_TOKENS.borderLight}`,
                    }}
                  >
                    <header
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        fontSize: TYPOGRAPHY.caption.fontSize,
                        fontWeight: 700,
                        color: TASKS_TOKENS.text,
                      }}
                    >
                      <span>{PR5_STAGE_LABELS[stage]}</span>
                      <span
                        data-testid={`issues-column-count-${stage}`}
                        style={{
                          padding: "1px 7px",
                          borderRadius: RADII.full,
                          backgroundColor: TASKS_TOKENS.surface,
                          color: TASKS_TOKENS.textMuted,
                          fontSize: TYPOGRAPHY.micro.fontSize,
                        }}
                      >
                        {cards.length}
                      </span>
                    </header>

                    {cards.length === 0 ? (
                      <p
                        data-testid={`issues-column-empty-${stage}`}
                        style={{ margin: "6px 0", fontSize: TYPOGRAPHY.caption.fontSize, color: TASKS_TOKENS.textFaint }}
                      >
                        {PR5_EMPTY_STAGE_COPY[stage]}
                      </p>
                    ) : (
                      cards.map((card) => (
                        <IssueBoardCard
                          key={card.threadId}
                          card={card}
                          selected={selectedThreadId === card.threadId}
                          onSelect={(tId) => setPanel({ kind: "issue", threadId: tId })}
                        />
                      ))
                    )}

                    {stage === "done" ? (
                      <button
                        type="button"
                        data-testid="issues-find-older-btn"
                        onClick={() => setPanel({ kind: "older" })}
                        style={{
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
                        }}
                      >
                        <TasksDesktopIcon name="search" size={14} />
                        Find older or cancelled
                      </button>
                    ) : null}
                  </section>
                );
              })}
            </div>
          )}
        </div>

        {panel?.kind === "issue" ? (
          <IssueDetailPanel
            threadId={panel.threadId}
            hostRoomId={effectiveRoomId}
            host={hostProp}
            onSelectThread={(tId) => setPanel({ kind: "issue", threadId: tId })}
            onClose={() => setPanel(null)}
            onMutated={() => {
              setBoardRevision((v) => v + 1);
              actions.refreshState?.(effectiveRoomId).catch(() => undefined);
            }}
          />
        ) : null}

        {panel?.kind === "older" ? (
          <OlderIssuesPanel
            spaceId={activeSpaceId}
            host={hostProp}
            onSelectThread={(tId) => setPanel({ kind: "issue", threadId: tId })}
            onClose={() => setPanel(null)}
          />
        ) : null}
      </div>

      <DesktopModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        testId="report-issue-modal"
        title="Report an issue"
        description="Track a bug, follow-up, or work item on the Space issues board."
        footer={
          <>
            <DesktopButton variant="ghost" onClick={() => setReportOpen(false)}>
              Cancel
            </DesktopButton>
            <DesktopButton
              variant="primary"
              disabled={!reportTitle.trim() || reporting}
              onClick={() => {
                handleReportSubmit({ preventDefault: () => undefined } as FormEvent).catch(() => undefined);
              }}
            >
              {reporting ? "Reporting…" : "Report issue"}
            </DesktopButton>
          </>
        }
      >
        <form
          onSubmit={(e) => {
            handleReportSubmit(e).catch(() => undefined);
          }}
          style={{ display: "flex", flexDirection: "column", gap: SPACING.sm }}
        >
          <input
            type="text"
            value={reportTitle}
            onChange={(e) => setReportTitle(e.target.value)}
            placeholder="Short issue summary"
            style={DESKTOP_INPUT_STYLE}
          />
          <textarea
            value={reportDetails}
            onChange={(e) => setReportDetails(e.target.value)}
            rows={4}
            placeholder="Steps to reproduce, impact, or acceptance criteria…"
            style={DESKTOP_TEXTAREA_STYLE}
          />
        </form>
      </DesktopModal>
    </div>
  );
}
