import { useCallback, useEffect, useMemo, useState } from "react";
import { STAGE_LABEL, VERDICT_LABEL, count } from "../format.js";
import type { LabReceipt, LabScoreboard as Scoreboard, LabStage, LabTrace, LabTraceQuery, LabVerdict } from "../model.js";
import { previewScoreboard, previewTrace } from "../preview.js";
import { LabReceiptCard } from "./LabReceiptCard.js";
import { LabReplayView } from "./LabReplay.js";
import { LabScoreboardView } from "./LabScoreboard.js";
import { DEFAULT_LAB_DESKTOP_UI_KIT, type LabDesktopHost, type LabDesktopUiKit } from "./types.js";

type LabTab = "trace" | "scoreboard" | "breakage" | "replay";
type StageFilter = "all" | LabStage;

const WINDOWS = (
  [
    ["1", "24 h"],
    ["7", "7 days"],
    ["30", "30 days"],
  ] as const
).map(([value, label]) => ({ value, label }));

const STAGE_FILTERS: ReadonlyArray<{ value: StageFilter; label: string }> = (
  [
    ["all", "All"],
    ["perceive", "Perceive"],
    ["revision", "Revision"],
    ["focus", "Focus"],
    ["wake", "Wake"],
    ["compact", "Compact"],
  ] as const
).map(([value, label]) => ({ value, label }));

function errText(err: unknown): string {
  return err instanceof Error ? err.message : "The Lab could not be read.";
}

/** Reads a trace (or, in Preview Mode, the sample one) and lets a receipt's label change in place. */
function useLabTrace(host: LabDesktopHost, query: LabTraceQuery, reloadKey: number) {
  const api = host.api ?? null;
  const preview = host.preview ?? false;
  const [trace, setTrace] = useState<LabTrace | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const key = JSON.stringify(query);

  useEffect(() => {
    const controller = new AbortController();
    const q = JSON.parse(key) as LabTraceQuery;
    setLoading(true);
    Promise.resolve()
      .then(() => (preview || !api ? previewTrace(q) : api.getTrace(q, controller.signal)))
      .then((next) => {
        setTrace(next);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setError(errText(err));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [api, preview, key, reloadKey]);

  const relabel = useCallback((id: string, verdict: LabVerdict) => {
    setTrace((t) =>
      t
        ? { ...t, receipts: t.receipts.map((r) => (r.id === id ? { ...r, label: { receiptId: id, verdict, at: Date.now() / 1000 } } : r)) }
        : t,
    );
  }, []);

  return { trace, error, loading, relabel };
}

function useLabel(host: LabDesktopHost, onLabeled: (id: string, verdict: LabVerdict) => void) {
  const api = host.api ?? null;
  const preview = host.preview ?? false;
  const toast = host.toast;
  const [busy, setBusy] = useState(false);
  return {
    busy,
    label: (receipt: LabReceipt, verdict: LabVerdict) => {
      setBusy(true);
      Promise.resolve()
        .then(() => (preview || !api ? undefined : api.labelReceipt({ receiptId: receipt.id, verdict })))
        .then(() => {
          onLabeled(receipt.id, verdict);
          toast?.({ title: `Labeled ${VERDICT_LABEL[verdict]}`, description: receipt.id, tone: "success", durationMs: 1800 });
        })
        .catch((err: unknown) => toast?.({ title: "Label not kept", description: errText(err), tone: "danger" }))
        .finally(() => setBusy(false))
        .catch(() => undefined);
    },
  };
}

function ReceiptList({
  trace,
  loading,
  error,
  empty,
  onLabel,
  labeling,
  openFirst,
  alwaysLabel,
  ui,
}: {
  trace: LabTrace | null;
  loading: boolean;
  error: string | null;
  empty: { title: string; description: string };
  onLabel?: (receipt: LabReceipt, verdict: LabVerdict) => void;
  labeling?: boolean;
  openFirst?: boolean;
  alwaysLabel?: boolean;
  ui: LabDesktopUiKit;
}) {
  const { EmptyState, Icon } = ui;
  if (error) return <p className="lab-error">{error}</p>;
  if (!trace && loading) return <p className="lab-muted">Reading receipts…</p>;
  if (!trace || trace.receipts.length === 0)
    return <EmptyState icon={<Icon name="activity" className="h-5 w-5" />} title={empty.title} description={empty.description} />;
  return (
    <div className="lab-list">
      {trace.receipts.map((r, i) => (
        <LabReceiptCard
          key={r.id}
          receipt={r}
          defaultOpen={openFirst && i === 0}
          onLabel={onLabel}
          labeling={labeling}
          alwaysLabel={alwaysLabel}
          ui={ui}
        />
      ))}
      {trace.total > trace.receipts.length && (
        <p className="lab-muted">
          Showing {count(trace.receipts.length)} of {count(trace.total)}. Narrow the search to see the rest.
        </p>
      )}
    </div>
  );
}

function TraceView({ days, reloadKey, host, ui }: { days: number; reloadKey: number; host: LabDesktopHost; ui: LabDesktopUiKit }) {
  const { Icon, Input, SegmentedControl, Switch } = ui;
  const [q, setQ] = useState("");
  const [stage, setStage] = useState<StageFilter>("all");
  const [anomalies, setAnomalies] = useState(false);
  const [context, setContext] = useState(false);
  const [debounced, setDebounced] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(q.trim()), 250);
    return () => clearTimeout(timer);
  }, [q]);
  const query = useMemo<LabTraceQuery>(
    () => ({
      days,
      ...(stage === "all" ? {} : { stage }),
      ...(debounced ? { q: debounced } : {}),
      ...(anomalies ? { anomalies: true } : {}),
      ...(context ? {} : { decisions: true }),
    }),
    [days, stage, debounced, anomalies, context],
  );
  const { trace, error, loading, relabel } = useLabTrace(host, query, reloadKey);
  const { label, busy } = useLabel(host, relabel);
  return (
    <div className="lab-section" data-testid="lab-trace">
      <div className="lab-filters">
        <div className="lab-search">
          <Input
            leading={<Icon name="search" className="h-3.5 w-3.5" />}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onClear={() => setQ("")}
            placeholder="Search receipts…"
            aria-label="Search receipts"
          />
        </div>
        <SegmentedControl size="sm" aria-label="Stage" options={STAGE_FILTERS} value={stage} onChange={setStage} />
        <div className="lab-switches">
          <Switch checked={anomalies} onCheckedChange={setAnomalies} label="Only anomalies" />
          <Switch checked={context} onCheckedChange={setContext} label="Context events" />
        </div>
      </div>
      {trace && (
        <div className="lab-sources" aria-label="Receipts per stage">
          {trace.sources.map((s) => (
            <span key={s.stage} className={s.live ? "lab-source" : "lab-source lab-source-soon"}>
              {STAGE_LABEL[s.stage]} <strong>{s.live ? count(s.receipts) : "soon"}</strong>
            </span>
          ))}
          <span className="lab-source lab-source-total">
            {count(trace.total)} matching · last {trace.days === 1 ? "24 h" : `${trace.days} days`}
          </span>
        </div>
      )}
      <ReceiptList
        trace={trace}
        loading={loading}
        error={error}
        onLabel={label}
        labeling={busy}
        openFirst
        ui={ui}
        empty={{
          title: "No receipts yet",
          description: "Stage receipts appear here as turns run.",
        }}
      />
    </div>
  );
}

function BreakageView({ days, reloadKey, host, ui }: { days: number; reloadKey: number; host: LabDesktopHost; ui: LabDesktopUiKit }) {
  const { Switch } = ui;
  const [unlabeled, setUnlabeled] = useState(true);
  const query = useMemo<LabTraceQuery>(() => ({ days, anomalies: true, ...(unlabeled ? { unlabeled: true } : {}) }), [days, unlabeled]);
  const { trace, error, loading, relabel } = useLabTrace(host, query, reloadKey);
  const { label, busy } = useLabel(host, relabel);
  return (
    <div className="lab-section" data-testid="lab-breakage">
      <div className="lab-filters">
        <p className="lab-lede">Anomalies worth labeling; verdicts feed calibration and evals.</p>
        <Switch checked={unlabeled} onCheckedChange={setUnlabeled} label="Unlabeled only" />
      </div>
      <ReceiptList
        trace={trace}
        loading={loading}
        error={error}
        onLabel={label}
        labeling={busy}
        alwaysLabel
        ui={ui}
        empty={{ title: "Nothing to look at", description: "No uncertain or deferred decisions in this window." }}
      />
    </div>
  );
}

function ScoreboardTab({ days, reloadKey, host }: { days: number; reloadKey: number; host: LabDesktopHost }) {
  const api = host.api ?? null;
  const preview = host.preview ?? false;
  const [board, setBoard] = useState<Scoreboard | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    Promise.resolve()
      .then(() => (preview || !api ? previewScoreboard(days) : api.getScoreboard(days, controller.signal)))
      .then((next) => {
        setBoard(next);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setError(errText(err));
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [api, preview, days, reloadKey]);
  if (error) return <p className="lab-error">{error}</p>;
  if (!board) return <p className="lab-muted">Measuring…</p>;
  return <LabScoreboardView board={board} />;
}

export interface LabPageProps {
  readonly host?: LabDesktopHost;
  readonly ui?: LabDesktopUiKit;
}

const DEFAULT_HOST: LabDesktopHost = { preview: true };

/** Developer Mode's Lab: Pipeline Trace, Scoreboard, Breakage Queue and 7-Day Replay. */
export function LabPage({ host = DEFAULT_HOST, ui = DEFAULT_LAB_DESKTOP_UI_KIT }: LabPageProps) {
  const { Badge, Button, Icon, SegmentedControl, Tab, TabList, TabPanel, Tabs } = ui;
  const [tab, setTab] = useState<LabTab>("trace");
  const [windowDays, setWindowDays] = useState<(typeof WINDOWS)[number]["value"]>("7");
  const [reloadKey, setReloadKey] = useState(0);
  const preview = host.preview ?? false;
  const days = Number(windowDays);
  return (
    <div className="lab-page" data-testid="lab-page">
      <div className="lab-inner">
        <header className="lab-header">
          <div>
            <h1 className="lab-title">
              Lab <Badge tone="accent">Developer Mode</Badge>
              {preview && <Badge tone="neutral">Preview data</Badge>}
            </h1>
            <p className="lab-lede">Gate numbers, scoreboard metrics, and offline replay.</p>
          </div>
          <div className="lab-header-actions">
            <SegmentedControl size="sm" aria-label="Window" options={WINDOWS} value={windowDays} onChange={setWindowDays} />
            <Button
              size="sm"
              variant="secondary"
              iconLeft={<Icon name="refresh" className="h-3.5 w-3.5" />}
              onClick={() => setReloadKey((k) => k + 1)}
            >
              Refresh
            </Button>
          </div>
        </header>
        <Tabs value={tab} onValueChange={(v) => setTab(v as LabTab)}>
          <TabList aria-label="Lab views">
            <Tab value="trace">Pipeline Trace</Tab>
            <Tab value="scoreboard">Scoreboard</Tab>
            <Tab value="breakage">Breakage Queue</Tab>
            <Tab value="replay">7-Day Replay</Tab>
          </TabList>
          {(
            [
              ["trace", <TraceView days={days} reloadKey={reloadKey} host={host} ui={ui} />],
              ["scoreboard", <ScoreboardTab days={days} reloadKey={reloadKey} host={host} />],
              ["breakage", <BreakageView days={days} reloadKey={reloadKey} host={host} ui={ui} />],
              ["replay", <LabReplayView days={days} host={host} ui={ui} />],
            ] as const
          ).map(([value, panel]) => (
            <TabPanel key={value} value={value} className="lab-panel">
              {panel}
            </TabPanel>
          ))}
        </Tabs>
      </div>
    </div>
  );
}
