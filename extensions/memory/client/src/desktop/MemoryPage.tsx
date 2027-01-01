import { useCallback, useEffect, useMemo, useState, type ComponentType, type ReactNode } from "react";
import type { Fact, FactsPage, SettingsChange, TrialRule } from "@opensecond/api-types";
import { W3_DEMO_MEMORY, type MemoryTeammateRole } from "./memoryDemo.js";

const EMPTY: FactsPage = { facts: [], lessons: [], trials: [] };
const DAY_MS = 86_400_000;

/** Toast notification payload dispatched via [`MemoryPageHost.pushToast`]. */
export interface MemoryPageToastInput {
  readonly title: string;
  readonly description?: string;
  readonly tone?: "info" | "success" | "warn" | "danger";
}

/** Work header tabs shown on the Desktop Memory page. */
export type MemoryWorkTab = "goals" | "people" | "review" | "memory";

export interface MemoryWorkHeaderTabOption<T extends string = string> {
  readonly id: T;
  readonly label: ReactNode;
  readonly count?: number;
  readonly testId?: string;
}

export interface MemoryWorkHeaderProps<T extends string = string> {
  readonly title?: ReactNode;
  readonly tabs?: readonly MemoryWorkHeaderTabOption<T>[];
  readonly active?: T | null;
  readonly onTabChange?: (next: T) => void;
  readonly action?: ReactNode;
  readonly trailing?: ReactNode;
  readonly testId?: string;
  readonly className?: string;
}

export interface MemoryWarmPageProps {
  readonly children: ReactNode;
  readonly className?: string;
  readonly testId?: string;
  readonly look?: string;
}

export interface MemoryWarmButtonProps {
  readonly tone?: "default" | "sun" | "ink" | "quiet";
  readonly size?: "sm" | "md" | "lg";
  readonly icon?: ReactNode;
  readonly disabled?: boolean;
  readonly onClick?: () => void;
  readonly className?: string;
  readonly children?: ReactNode;
  readonly "data-testid"?: string;
}

export interface MemoryWarmTagProps {
  readonly tone?: "neutral" | "sun" | "ok";
  readonly dot?: boolean;
  readonly strong?: boolean;
  readonly testId?: string;
  readonly className?: string;
  readonly children?: ReactNode;
}

export interface MemoryWarmProgressProps {
  readonly value: number;
  readonly color?: string;
  readonly label: string;
  readonly thin?: boolean;
}

export interface MemoryCastTileProps {
  readonly role: MemoryTeammateRole;
  readonly size?: number;
  readonly radius?: number;
  readonly className?: string;
}

export interface MemoryInitialsTileProps {
  readonly name: string;
  readonly size?: number;
  readonly radius?: number;
  readonly className?: string;
}

export interface MemoryPageIconProps {
  readonly name: "search";
  readonly className?: string;
  readonly "aria-hidden"?: boolean | "true" | "false";
}

/** UI primitives injected by the Desktop host shell into [`MemoryPage`]. */
export interface MemoryPageUiKit {
  readonly WarmPage: ComponentType<MemoryWarmPageProps>;
  readonly WorkHeader: <T extends string = string>(props: MemoryWorkHeaderProps<T>) => ReactNode;
  readonly WarmButton: ComponentType<MemoryWarmButtonProps>;
  readonly WarmTag: ComponentType<MemoryWarmTagProps>;
  readonly WarmProgress: ComponentType<MemoryWarmProgressProps>;
  readonly CastTile: ComponentType<MemoryCastTileProps>;
  readonly InitialsTile: ComponentType<MemoryInitialsTileProps>;
  readonly Icon: ComponentType<MemoryPageIconProps>;
}

/** Host capabilities injected by the Desktop shell into [`MemoryPage`]. */
export interface MemoryPageHost {
  readonly ownerName?: string;
  readonly isPreview?: boolean;
  readonly demo?: boolean;
  readonly previewFacts?: FactsPage;
  readonly tasksEnabled?: boolean;
  readonly initialPage?: FactsPage;
  readonly loadFacts?: () => Promise<FactsPage | null>;
  readonly applySettings?: (patch: SettingsChange) => Promise<void>;
  readonly exportMemory?: (page: FactsPage) => Promise<void>;
  readonly openAboutYou?: () => void;
  readonly onSelectWorkTab?: (tab: MemoryWorkTab) => void;
  readonly pushToast?: (toast: MemoryPageToastInput) => void;
  readonly headerTrailing?: ReactNode;
  readonly now?: () => number;
}

/** Props accepted by the colocated Desktop [`MemoryPage`] component. */
export interface MemoryPageProps {
  readonly host?: MemoryPageHost;
  readonly uiKit?: Partial<MemoryPageUiKit>;
}

function FallbackWarmPage({ children, className, testId, look }: MemoryWarmPageProps) {
  return (
    <div data-testid={testId} data-look={look} className={className ? `wk ${className}` : "wk"}>
      {children}
    </div>
  );
}

function FallbackWorkHeader<T extends string = string>({
  title = "Work",
  tabs,
  active = null,
  onTabChange,
  action,
  trailing,
  testId = "work-header",
  className,
}: MemoryWorkHeaderProps<T>) {
  return (
    <header data-testid={testId} className={className}>
      <b>{title}</b>
      {tabs && tabs.length > 0 && (
        <div role="tablist" aria-label="Sections">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active === tab.id}
              data-testid={tab.testId ?? `work-tab-${tab.id}`}
              onClick={() => onTabChange?.(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}
      {action}
      {trailing}
    </header>
  );
}

function FallbackWarmButton({
  tone = "default",
  size = "md",
  icon,
  disabled,
  onClick,
  className,
  children,
  "data-testid": testId,
}: MemoryWarmButtonProps) {
  const classes = [
    "wk-btn",
    tone === "sun" ? "sun" : "",
    tone === "ink" ? "ink" : "",
    tone === "quiet" ? "q" : "",
    size === "sm" ? "sm" : "",
    size === "lg" ? "lg" : "",
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <button type="button" data-testid={testId} disabled={disabled} onClick={onClick} className={classes}>
      {icon}
      {children}
    </button>
  );
}

function FallbackWarmTag({ tone = "neutral", dot, strong, testId, className, children }: MemoryWarmTagProps) {
  const classes = ["wk-tg", tone === "sun" ? "sun" : "", tone === "ok" ? "ok" : "", strong ? "strong" : "", className ?? ""]
    .filter(Boolean)
    .join(" ");
  return (
    <span data-testid={testId} className={classes}>
      {dot && <span aria-hidden="true" className={tone === "neutral" ? "wk-dot" : `wk-dot ${tone}`} />}
      {children}
    </span>
  );
}

function FallbackWarmProgress({ value, color, label, thin }: MemoryWarmProgressProps) {
  const pct = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct * 100)}
      className={thin ? "wk-pb thin" : "wk-pb"}
    >
      <i style={{ width: `${pct * 100}%`, ...(color ? { background: color } : {}) }} />
    </div>
  );
}

function FallbackCastTile({ role, size = 40, radius, className }: MemoryCastTileProps) {
  return (
    <span
      aria-hidden="true"
      data-role={role}
      className={className}
      style={{
        display: "inline-grid",
        placeItems: "center",
        width: size,
        height: size,
        borderRadius: radius ?? Math.round(size * 0.3),
        flexShrink: 0,
      }}
    >
      {role[0]?.toUpperCase() ?? "?"}
    </span>
  );
}

function FallbackInitialsTile({ name, size = 40, radius, className }: MemoryInitialsTileProps) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("");
  return (
    <span
      aria-hidden="true"
      className={className}
      style={{
        display: "inline-grid",
        placeItems: "center",
        width: size,
        height: size,
        borderRadius: radius ?? Math.round(size * 0.3),
        fontSize: Math.round(size * 0.35),
        fontWeight: 600,
        flexShrink: 0,
      }}
    >
      {initials}
    </span>
  );
}

function FallbackIcon({ className, "aria-hidden": ariaHidden = true }: MemoryPageIconProps) {
  return (
    <svg
      aria-hidden={ariaHidden}
      width={16}
      height={16}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <circle cx="11" cy="11" r="8" />
      <line x1="21" y1="21" x2="16.65" y2="16.65" />
    </svg>
  );
}

/** Minimal framework-only fallback UI kit used when a host shell omits custom design-system primitives. */
export const DEFAULT_MEMORY_PAGE_UI_KIT: MemoryPageUiKit = {
  WarmPage: FallbackWarmPage,
  WorkHeader: FallbackWorkHeader,
  WarmButton: FallbackWarmButton,
  WarmTag: FallbackWarmTag,
  WarmProgress: FallbackWarmProgress,
  CastTile: FallbackCastTile,
  InitialsTile: FallbackInitialsTile,
  Icon: FallbackIcon,
};

function categoryLabel(category: string): string {
  const c = category.trim();
  return c ? `${c[0]?.toUpperCase() ?? ""}${c.slice(1)}` : "Note";
}

/** Which day of its trial a habit is on, and how long the trial runs. */
export function trialDays(trial: Pick<TrialRule, "at" | "ends">, now = Date.now()): { day: number; total: number } {
  const start = Date.parse(trial.at);
  const end = Date.parse(trial.ends);
  const total = Number.isFinite(start) && Number.isFinite(end) && end > start ? Math.max(1, Math.round((end - start) / DAY_MS)) : 14;
  const day = Number.isFinite(start) ? Math.min(total, Math.max(1, Math.floor((now - start) / DAY_MS) + 1)) : 1;
  return { day, total };
}

function SectionHead({ title, note, trail }: { readonly title: string; readonly note: string; readonly trail?: ReactNode }) {
  return (
    <div className="flex items-center gap-2.5">
      <b className="wk-sm">{title}</b>
      <span className="wk-xs wk-ft">{note}</span>
      {trail && <span className="ml-auto">{trail}</span>}
    </div>
  );
}

function ConfirmCard({
  ui,
  id,
  text,
  from,
  onDrop,
  onKeep,
}: {
  readonly ui: MemoryPageUiKit;
  readonly id: string;
  readonly text: string;
  readonly from: string;
  readonly onDrop?: () => void;
  readonly onKeep?: () => void;
}) {
  const { WarmButton } = ui;
  return (
    <div className="wk-card w3-confirm" data-testid={`memory-confirm-${id}`}>
      <div className="min-w-0 flex-1">
        <div className="w3-mem-t">{text}</div>
        {from && <div className="wk-xs wk-ft">{from}</div>}
      </div>
      <WarmButton size="sm" onClick={onDrop}>
        Not true
      </WarmButton>
      <WarmButton size="sm" tone="sun" onClick={onKeep}>
        Keep it
      </WarmButton>
    </div>
  );
}

function LearnedRow(props: {
  readonly ui: MemoryPageUiKit;
  readonly id: number;
  readonly role: MemoryTeammateRole;
  readonly text: string;
  readonly from: string;
  readonly day: number;
  readonly total: number;
  readonly onDrop?: () => void;
  readonly onKeep?: () => void;
}) {
  const { CastTile, WarmButton, WarmProgress } = props.ui;
  return (
    <div className="w3-learn" data-testid={`memory-trial-${props.id}`}>
      <CastTile role={props.role} size={32} radius={10} />
      <div className="min-w-0 flex-1">
        <div className="w3-mem-t">{props.text}</div>
        {props.from && <div className="wk-xs wk-ft">{props.from}</div>}
        <div className="mt-1.5 flex items-center gap-2">
          <div className="w-[140px]">
            <WarmProgress
              value={props.day / props.total}
              color="var(--eh-text)"
              label={`${props.text}, day ${props.day} of ${props.total}`}
            />
          </div>
          <span className="wk-xs wk-mt">
            Day {props.day} of {props.total}
          </span>
        </div>
      </div>
      <WarmButton size="sm" onClick={props.onDrop}>
        Drop
      </WarmButton>
      <WarmButton size="sm" tone="sun" onClick={props.onKeep}>
        Keep
      </WarmButton>
    </div>
  );
}

/**
 * Work › Memory (W3.4): what OpenSecond heard and wants confirmed, what it always keeps in mind, the habits it is
 * trying out, and your data. Live mode maps the facts page; anything the server does not send stays hidden.
 */
export function MemoryPage({ host, uiKit }: MemoryPageProps = {}) {
  const ui = useMemo<MemoryPageUiKit>(() => ({ ...DEFAULT_MEMORY_PAGE_UI_KIT, ...uiKit }), [uiKit]);
  const { WarmPage, WorkHeader, WarmButton, WarmTag, CastTile, InitialsTile, Icon } = ui;

  const isPreview = Boolean(host?.isPreview);
  const demo = Boolean(host?.demo);
  const ownerName = host?.ownerName;
  const previewFacts = host?.previewFacts ?? EMPTY;
  const tasksEnabled = Boolean(host?.tasksEnabled);
  const loadFacts = host?.loadFacts;
  const applySettings = host?.applySettings;
  const exportMemory = host?.exportMemory;
  const openAboutYou = host?.openAboutYou;
  const onSelectWorkTab = host?.onSelectWorkTab;
  const pushToast = host?.pushToast;
  const nowFn = host?.now;

  const [page, setPage] = useState<FactsPage>(() => host?.initialPage ?? (isPreview ? previewFacts : EMPTY));
  const [exporting, setExporting] = useState(false);

  const load = useCallback(async () => {
    if (isPreview) {
      setPage(previewFacts);
      return;
    }
    if (!loadFacts) {
      setPage(host?.initialPage ?? EMPTY);
      return;
    }
    const next = await loadFacts();
    setPage(next ?? EMPTY);
  }, [host?.initialPage, isPreview, loadFacts, previewFacts]);

  useEffect(() => {
    load().catch(() => undefined);
  }, [load]);

  /** Sends one memory change, or applies it locally in preview. */
  const apply = (patch: SettingsChange, local: (p: FactsPage) => FactsPage) => {
    if (isPreview || !applySettings) {
      setPage(local);
      return;
    }
    applySettings(patch)
      .then(() => load())
      .catch((err: unknown) =>
        pushToast?.({
          title: "Couldn’t update memory",
          description: err instanceof Error ? err.message : undefined,
          tone: "danger",
        }),
      );
  };

  const confirmFact = (id: string) =>
    apply({ factConfirm: id }, (p) => ({ ...p, facts: p.facts.map((f) => (f.id === id ? { ...f, pending: false } : f)) }));
  const dropFact = (id: string) => apply({ factDrop: id }, (p) => ({ ...p, facts: p.facts.filter((f) => f.id !== id) }));
  const keepTrial = (id: number) => apply({ trialKeep: id }, (p) => ({ ...p, trials: (p.trials ?? []).filter((t) => t.id !== id) }));
  const dropTrial = (id: number) => apply({ trialDrop: id }, (p) => ({ ...p, trials: (p.trials ?? []).filter((t) => t.id !== id) }));

  const exportAll = async () => {
    if (!exportMemory) return;
    setExporting(true);
    try {
      await exportMemory(page);
      pushToast?.({ title: "Exported your memory", tone: "success" });
    } catch (err: unknown) {
      pushToast?.({ title: "Export failed", description: err instanceof Error ? err.message : "Error", tone: "danger" });
    } finally {
      setExporting(false);
    }
  };

  const pending = useMemo(() => page.facts.filter((f) => f.pending), [page.facts]);
  const always = useMemo(
    () =>
      page.facts
        .filter((f) => !f.pending && f.category !== "people" && f.profile !== "hide")
        .sort((a, b) => Number(b.profile === "pin") - Number(a.profile === "pin"))
        .slice(0, 6),
    [page.facts],
  );
  const trials = page.trials ?? [];
  const lessons = page.lessons ?? [];

  const workTabs: MemoryWorkHeaderTabOption<MemoryWorkTab>[] = [
    ...(tasksEnabled ? [{ id: "goals" as const, label: "Goals" }] : []),
    { id: "people", label: "People" },
    ...(tasksEnabled ? [{ id: "review" as const, label: "Review" }] : []),
    { id: "memory", label: "Memory" },
  ];

  const header = (
    <WorkHeader
      active="memory"
      tabs={workTabs}
      onTabChange={(tab) => onSelectWorkTab?.(tab)}
      trailing={host?.headerTrailing}
      action={
        <WarmButton
          size="sm"
          data-testid="memory-search"
          icon={<Icon name="search" aria-hidden="true" className="h-4 w-4" />}
          onClick={openAboutYou}
        >
          Search memory
        </WarmButton>
      }
    />
  );

  const waiting = demo ? W3_DEMO_MEMORY.confirm.length : pending.length;
  const factLine = (f: Fact) => (f.title && f.text && f.title !== f.text ? `${f.title}: ${f.text}` : f.text || f.title);
  const nowMs = nowFn ? nowFn() : undefined;

  return (
    <WarmPage testId="memory-page" look="w3.4">
      {header}
      <div className="wk-scroll">
        <div className="wk-pg">
          <div className="flex items-center gap-4">
            <InitialsTile name={ownerName || "You"} size={52} radius={26} />
            <div>
              <h1 className="wk-h1">Memory</h1>
              <p className="wk-sub mt-0.5">What OpenSecond knows about you, your people and your goals. Only you see this.</p>
            </div>
          </div>
          <div className="w3-mem">
            <div>
              <SectionHead
                title="Confirm"
                note="Heard from someone else. Kept only if you say so."
                trail={
                  waiting > 0 ? (
                    <WarmTag tone="sun" dot testId="memory-waiting">
                      {waiting} waiting
                    </WarmTag>
                  ) : undefined
                }
              />
              <div className="mt-2.5">
                {demo ? (
                  W3_DEMO_MEMORY.confirm.map((c) => <ConfirmCard key={c.id} ui={ui} id={c.id} text={c.text} from={c.from} />)
                ) : pending.length > 0 ? (
                  pending.map((f) => (
                    <ConfirmCard
                      key={f.id}
                      ui={ui}
                      id={f.id}
                      text={factLine(f)}
                      from={f.from ? `From ${f.from}` : f.source}
                      onDrop={() => dropFact(f.id)}
                      onKeep={() => confirmFact(f.id)}
                    />
                  ))
                ) : (
                  <p className="wk-sm wk-mt">Nothing to check right now.</p>
                )}
              </div>

              <div className="mt-[22px]">
                <SectionHead
                  title="Always in mind"
                  note="Used in every chat"
                  trail={
                    <button type="button" className="wk-lnk" data-testid="memory-edit" onClick={openAboutYou}>
                      Edit
                    </button>
                  }
                />
              </div>
              <div className="wk-cw mt-2.5 px-4 py-0.5" data-testid="memory-always">
                {demo
                  ? W3_DEMO_MEMORY.always.map((a) => (
                      <div key={a.id} className="w3-aim">
                        <span>{a.label}</span>
                        <span>{a.text}</span>
                        <span>{a.pinned ? "Pinned" : ""}</span>
                      </div>
                    ))
                  : always.map((f) => (
                      <div key={f.id} className="w3-aim">
                        <span>{categoryLabel(f.category)}</span>
                        <span>{factLine(f)}</span>
                        <span>{f.profile === "pin" ? "Pinned" : ""}</span>
                      </div>
                    ))}
                {!demo && always.length === 0 && <p className="wk-sm wk-mt py-3">Tell OpenSecond about yourself and it shows here.</p>}
              </div>

              {(demo || trials.length > 0) && (
                <>
                  <div className="mt-[22px]">
                    <SectionHead title="Learned" note="Habits on a 14-day trial. Keep what works." />
                  </div>
                  <div className="wk-card mt-2.5 px-4 py-0.5">
                    {demo
                      ? W3_DEMO_MEMORY.learned.map((l) => (
                          <LearnedRow key={l.id} ui={ui} id={l.id} role={l.role} text={l.text} from={l.from} day={l.day} total={14} />
                        ))
                      : trials.map((t) => {
                          const { day, total } = trialDays(t, nowMs);
                          return (
                            <LearnedRow
                              key={t.id}
                              ui={ui}
                              id={t.id}
                              role="lead"
                              text={t.text}
                              from={t.said ? `From “${t.said}”` : ""}
                              day={day}
                              total={total}
                              onDrop={() => dropTrial(t.id)}
                              onKeep={() => keepTrial(t.id)}
                            />
                          );
                        })}
                  </div>
                </>
              )}
            </div>

            <div className="grid content-start gap-3.5">
              {(demo || lessons.length > 0 || pending.length > 0) && (
                <div className="wk-cw px-[18px] py-4" data-testid="memory-week">
                  <b className="wk-sm">This week</b>
                  <p className="wk-sm wk-mt mt-1">
                    {demo
                      ? W3_DEMO_MEMORY.week
                      : [
                          lessons.length > 0 ? `Learned ${lessons.length} new ${lessons.length === 1 ? "thing" : "things"}.` : "",
                          pending.length > 0 ? `${pending.length} ${pending.length === 1 ? "thing needs" : "things need"} a check.` : "",
                        ]
                          .filter(Boolean)
                          .join(" ")}
                  </p>
                </div>
              )}
              {demo && (
                <div className="wk-card px-[18px] py-3.5">
                  <b className="wk-sm">Each teammate’s notes</b>
                  <p className="wk-xs wk-ft">Private to that teammate unless you share</p>
                  <div className="mt-1.5">
                    {W3_DEMO_MEMORY.teammates.map((t) => (
                      <div key={t.role} className="w3-side-row">
                        <CastTile role={t.role} size={26} radius={8} />
                        <b className="flex-1">{t.name}</b>
                        <span className="wk-xs wk-ft">{t.notes} notes</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <div className="wk-card w3-data px-[18px] py-3.5">
                <b className="wk-sm">Your data</b>
                <button
                  type="button"
                  data-testid="memory-export"
                  disabled={exporting}
                  onClick={() => {
                    exportAll().catch(() => undefined);
                  }}
                >
                  {demo ? "Export everything (Markdown)" : exporting ? "Exporting…" : "Export everything"}
                </button>
                {demo ? (
                  <>
                    <button type="button">Never remember the {W3_DEMO_MEMORY.privateChat} chat</button>
                    <button type="button" className="ink">
                      Forget everything…
                    </button>
                  </>
                ) : (
                  <button type="button" className="ink" data-testid="memory-settings" onClick={openAboutYou}>
                    Manage in Settings…
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </WarmPage>
  );
}
