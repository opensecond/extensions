import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import type { Issue } from "@opensecond/api-types";
import { RADII, SPACING, TYPOGRAPHY } from "@opensecond/design-tokens";
import { useTasksDesktopHost, type TasksDesktopHostBridge } from "../host.js";
import { TasksDesktopIcon } from "../icons.js";
import { DESKTOP_PAGE_STYLE, TASKS_TOKENS } from "../theme.js";

/** A task as NewTabPage ranks it: whether it belongs to the active channel breaks ties. */
export interface NewTabTask {
  readonly issue: Issue;
  readonly here: boolean;
}

export interface NewTabGroup {
  readonly id: "needs" | "working" | "recent";
  readonly label: string;
  readonly tasks: readonly Issue[];
}

export const NEW_TAB_CLEAN_SCORE = 40;
export const NEW_TAB_GROUP_LIMIT = 4;
export const NEW_TAB_RESULT_LIMIT = 8;

const isArchived = (i: Issue) => i.section === "archived";
const isFinished = (i: Issue) => i.status === "done" || i.status === "canceled";
const isNeedsYou = (i: Issue) => !isFinished(i) && (i.status === "waiting" || i.section === "needs_you");
const isWorking = (i: Issue) => !isFinished(i) && (i.status === "working" || i.section === "running");
const foldText = (text: string) => text.toLowerCase().normalize("NFKD");

/** Scores how well one task matches a NewTab search query by key, title, or project. */
export function matchNewTabScore(issue: Issue, query: string): number {
  const q = foldText(query.trim());
  if (!q) return 0;
  const key = foldText(issue.key);
  const bareKey = key.replace(/[^a-z0-9]/g, "");
  const bareQ = q.replace(/[^a-z0-9]/g, "");
  const digits = key.replace(/\D/g, "");
  if (key === q || (bareQ && bareKey === bareQ) || (/^\d+$/.test(q) && (digits === q || String(issue.id) === q))) return 100;
  const keyPrefix = bareKey.startsWith(bareQ) || (/^\d+$/.test(bareQ) && digits.startsWith(bareQ));
  if (bareQ.length >= 2 && /\d/.test(bareQ) && keyPrefix) return 80;
  const title = foldText(issue.title);
  if (title.startsWith(q)) return 70;
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (new RegExp(`(^|[^a-z0-9])${escaped}`).test(title)) return 60;
  if (title.includes(q)) return 45;
  const project = foldText(issue.project ?? "");
  if (project && project.startsWith(q)) return 30;
  const words = q.split(/\s+/).filter(Boolean);
  const hay = `${key} ${title} ${project}`;
  if (words.length > 1 && words.every((w) => hay.includes(w))) return 35;
  if (project.includes(q)) return 20;
  return 0;
}

const compareNewer = (a: Issue, b: Issue) => (b.updated ?? "").localeCompare(a.updated ?? "");

/** Searches workspace tasks by key, title, or project for the channel strip New Tab. */
export function searchNewTabTasks(
  tasks: readonly NewTabTask[],
  query: string,
  limit = NEW_TAB_RESULT_LIMIT,
): { readonly issue: Issue; readonly score: number }[] {
  if (!query.trim()) return [];
  const scored: { issue: Issue; score: number; rank: number }[] = [];
  for (const { issue, here } of tasks) {
    if (isArchived(issue)) continue;
    const score = matchNewTabScore(issue, query);
    if (!score) continue;
    scored.push({ issue, score, rank: score + (isFinished(issue) ? -12 : 0) + (here ? 4 : 0) });
  }
  scored.sort((a, b) => b.rank - a.rank || compareNewer(a.issue, b.issue));
  return scored.slice(0, limit).map(({ issue, score }) => ({ issue, score }));
}

/** Builds Needs you / Working / Recent shortcut groups for an empty New Tab query. */
export function buildNewTabShortcutGroups(
  tasks: readonly NewTabTask[],
  recentIds: readonly number[],
  limit = NEW_TAB_GROUP_LIMIT,
): NewTabGroup[] {
  const open = tasks.filter((t) => !isArchived(t.issue));
  const byHere = (a: NewTabTask, b: NewTabTask) => Number(b.here) - Number(a.here) || compareNewer(a.issue, b.issue);
  const taken = new Set<number>();
  const pick = (list: NewTabTask[]) => {
    const out: Issue[] = [];
    for (const t of list) {
      if (out.length >= limit) break;
      if (taken.has(t.issue.id)) continue;
      taken.add(t.issue.id);
      out.push(t.issue);
    }
    return out;
  };
  const needs = pick(open.filter((t) => isNeedsYou(t.issue)).sort(byHere));
  const work = pick(open.filter((t) => isWorking(t.issue)).sort(byHere));
  const byId = new Map(open.map((t) => [t.issue.id, t]));
  const visited = recentIds.map((id) => byId.get(id)).filter((t): t is NewTabTask => Boolean(t && !isFinished(t.issue)));
  const touched = open.filter((t) => !isFinished(t.issue)).sort((a, b) => compareNewer(a.issue, b.issue));
  const recent = pick([...visited, ...touched]);
  return [
    { id: "needs" as const, label: "Needs you", tasks: needs },
    { id: "working" as const, label: "Working", tasks: work },
    { id: "recent" as const, label: "Recent", tasks: recent },
  ].filter((g) => g.tasks.length > 0);
}

/** Mood indicator for a New Tab task row. */
export function newTabTaskMood(issue: Issue): "needs" | "working" | "done" | "idle" {
  if (isNeedsYou(issue)) return "needs";
  if (isWorking(issue)) return "working";
  return isFinished(issue) ? "done" : "idle";
}

type Row =
  { readonly kind: "task"; readonly issue: Issue; readonly group: string | null } | { readonly kind: "create"; readonly title: string };

export interface NewTabPageProps {
  readonly roomId: number;
  readonly isMac?: boolean;
  readonly host?: TasksDesktopHostBridge;
  readonly onOpenTask?: (issue: Issue, beside: boolean) => void;
}

/**
 * Channel strip New Tab page: search tasks by key/title/project, jump to Needs you / Working / Recent
 * shortcuts, open a task in a tab or docked split pane, or start a new task right from the search box.
 */
export function NewTabPage({ roomId, isMac, host: hostProp, onOpenTask }: NewTabPageProps) {
  const { api, ui, state, actions, isPreview } = useTasksDesktopHost(hostProp);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listId = useId();
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);

  const macFlag = isMac ?? state.isMac ?? true;

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const issues = useMemo(() => state.issues ?? [], [state.issues]);
  const tasks = useMemo<NewTabTask[]>(
    () => issues.map((issue) => ({ issue, here: issue.channelId === roomId || issue.threadRoom === roomId })),
    [issues, roomId],
  );
  const recentIds = useMemo(
    () =>
      (state.history ?? [])
        .map((r) => (r.kind === "task" ? r.taskId : null))
        .filter((id): id is number => id != null)
        .reverse(),
    [state.history],
  );

  const trimmed = query.trim();
  const results = useMemo(() => searchNewTabTasks(tasks, trimmed), [tasks, trimmed]);
  const groups = useMemo(() => (trimmed ? [] : buildNewTabShortcutGroups(tasks, recentIds)), [recentIds, tasks, trimmed]);

  const rows: Row[] = trimmed
    ? [...results.map((r) => ({ kind: "task" as const, issue: r.issue, group: null })), { kind: "create", title: trimmed }]
    : groups.flatMap((g) => g.tasks.map((issue) => ({ kind: "task" as const, issue, group: g.id })));

  const fallback = trimmed ? ((results[0]?.score ?? 0) >= NEW_TAB_CLEAN_SCORE ? 0 : rows.length - 1) : 0;
  const selected = rows.length === 0 ? -1 : Math.min(picked ?? fallback, rows.length - 1);

  const openTask = (issue: Issue, beside = false) => {
    if (onOpenTask) {
      onOpenTask(issue, beside);
      return;
    }
    if (actions.openThread) {
      actions.openThread({ kind: "task", taskId: issue.id, roomId });
    } else {
      actions.navigate("tasks.detail", { taskId: issue.id });
    }
  };

  const createTask = async (title: string, beside = false) => {
    if (!title || creating) return;
    setCreating(true);
    try {
      if (isPreview || !api) {
        const nextId = Math.max(900, ...issues.map((i) => i.id)) + 1;
        const local: Issue = {
          id: nextId,
          key: `T-${nextId}`,
          title,
          owner: "owner",
          status: "todo",
          section: "not_started",
          priority: 2,
          today: false,
          updated: new Date().toISOString(),
        };
        actions.patchLocalState?.((prev) => ({ issues: [local, ...(prev.issues ?? [])] }));
        openTask(local, beside);
        return;
      }
      if (actions.applySettings) {
        await actions.applySettings({ taskCreate: title });
        await actions.refreshState?.(roomId);
      } else {
        const created = await api.tasks.create({ title });
        await actions.refreshState?.(roomId);
        if (created.id != null) {
          actions.navigate("tasks.detail", { taskId: created.id });
          return;
        }
      }
      ui.notify({ title: `Created "${title}"`, tone: "success" });
    } catch (err) {
      ui.notify({ title: "Could not create task", body: err instanceof Error ? err.message : undefined, tone: "danger" });
    } finally {
      setCreating(false);
    }
  };

  const runRow = (row: Row | undefined, beside = false) => {
    if (!row) return;
    if (row.kind === "task") openTask(row.issue, beside);
    else createTask(row.title, beside).catch(() => undefined);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (rows.length === 0) return;
      const step = e.key === "ArrowDown" ? 1 : -1;
      setPicked((Math.max(0, selected) + step + rows.length) % rows.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      runRow(rows[selected], e.altKey);
    } else if (e.key === "Escape" && query) {
      e.preventDefault();
      setQuery("");
      setPicked(null);
    }
  };

  const alt = macFlag ? "⌥" : "Alt";

  return (
    <div
      data-testid="new-tab-page"
      style={{
        ...DESKTOP_PAGE_STYLE,
        alignItems: "center",
        justifyContent: "flex-start",
        padding: "56px 24px 32px",
        overflowY: "auto",
      }}
    >
      <div style={{ width: "100%", maxWidth: 560, display: "flex", flexDirection: "column", gap: SPACING.md }}>
        <div style={{ textAlign: "center", marginBottom: 4 }}>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700, color: TASKS_TOKENS.text }}>Open or start a task</h1>
          <p style={{ margin: "6px 0 0", fontSize: TYPOGRAPHY.caption.fontSize, color: TASKS_TOKENS.textMuted }}>
            Search by key, title, or project. Enter opens in a tab; {alt}+Enter docks beside chat.
          </p>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            height: 44,
            padding: "0 14px",
            borderRadius: RADII.lg,
            border: `1px solid ${TASKS_TOKENS.borderHeavy}`,
            backgroundColor: TASKS_TOKENS.cardBg,
            boxShadow: TASKS_TOKENS.shadowMd,
          }}
        >
          <TasksDesktopIcon name="search" size={16} color={TASKS_TOKENS.textMuted} />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded={rows.length > 0}
            aria-controls={listId}
            aria-label="Find or create a task"
            data-testid="new-tab-search-input"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPicked(null);
            }}
            onKeyDown={onKeyDown}
            placeholder="Find a task by key or title, or type a new task…"
            style={{
              flex: 1,
              minWidth: 0,
              border: "none",
              background: "transparent",
              color: TASKS_TOKENS.text,
              fontSize: TYPOGRAPHY.body.fontSize,
              outline: "none",
            }}
          />
          {query ? (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => {
                setQuery("");
                setPicked(null);
              }}
              style={{ border: "none", background: "transparent", color: TASKS_TOKENS.textFaint, cursor: "pointer" }}
            >
              <TasksDesktopIcon name="x" size={15} />
            </button>
          ) : null}
        </div>

        <ul
          id={listId}
          role="listbox"
          data-testid="new-tab-results"
          style={{
            listStyle: "none",
            margin: 0,
            padding: 0,
            display: "flex",
            flexDirection: "column",
            gap: 4,
          }}
        >
          {rows.map((row, idx) => {
            const isSel = idx === selected;
            if (row.kind === "create") {
              return (
                <li
                  key="create-new"
                  role="option"
                  aria-selected={isSel}
                  data-testid="new-tab-create-row"
                  onMouseMove={() => idx !== selected && setPicked(idx)}
                  onClick={(e) => runRow(row, e.altKey)}
                  style={{
                    display: "flex",
                    height: 38,
                    alignItems: "center",
                    gap: 10,
                    padding: "0 12px",
                    borderRadius: RADII.md,
                    backgroundColor: isSel ? TASKS_TOKENS.selected : "transparent",
                    cursor: "pointer",
                    fontSize: TYPOGRAPHY.body.fontSize,
                    fontWeight: 600,
                    color: TASKS_TOKENS.text,
                  }}
                >
                  <TasksDesktopIcon name="plus" size={15} />
                  <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    Create task “{row.title}”
                  </span>
                  <span style={{ fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textFaint }}>Enter</span>
                </li>
              );
            }
            const mood = newTabTaskMood(row.issue);
            return (
              <li
                key={row.issue.id}
                role="option"
                aria-selected={isSel}
                data-testid={`new-tab-row-${row.issue.id}`}
                onMouseMove={() => idx !== selected && setPicked(idx)}
                onClick={(e) => runRow(row, e.altKey)}
                style={{
                  display: "flex",
                  height: 38,
                  alignItems: "center",
                  gap: 10,
                  padding: "0 12px",
                  borderRadius: RADII.md,
                  backgroundColor: isSel ? TASKS_TOKENS.selected : "transparent",
                  cursor: "pointer",
                  fontSize: TYPOGRAPHY.body.fontSize,
                }}
              >
                <span
                  aria-hidden="true"
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: RADII.full,
                    backgroundColor:
                      mood === "needs"
                        ? TASKS_TOKENS.ringNeeds
                        : mood === "working"
                          ? TASKS_TOKENS.success
                          : mood === "done"
                            ? TASKS_TOKENS.textFaint
                            : TASKS_TOKENS.borderHeavy,
                    flexShrink: 0,
                  }}
                />
                <span style={{ width: 58, fontFamily: "monospace", fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textFaint }}>
                  {row.issue.key}
                </span>
                <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: TASKS_TOKENS.text }}>
                  {row.issue.title}
                </span>
                {row.issue.project ? (
                  <span style={{ fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textFaint }}>{row.issue.project}</span>
                ) : null}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
