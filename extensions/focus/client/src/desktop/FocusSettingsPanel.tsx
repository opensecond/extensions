import { useState } from "react";
import type { FocusExtractionStatusView, FocusSummaryResponse, PluginDescriptor } from "@opensecond/api-types";
import type { ClientLiveEvent, HostUiBridge } from "@opensecond/client-kernel/host";
import { builtinAiLinkLabel } from "../model.js";
import {
  FocusBadge,
  FocusButton,
  FocusIcon,
  FocusSwitch,
  TOKENS,
  markBuiltinAiReveal,
  pluginHealthTone,
  resolveFocusClient,
  useFocusSummaryState,
  type FocusClientLike,
  type FocusNavigationTarget,
  type FocusSummaryStore,
} from "./primitives.js";

/** Props for the Desktop `settings.panel` Focus card. */
export interface FocusSettingsPanelProps {
  readonly plugin: PluginDescriptor;
  readonly client?: FocusClientLike | null;
  readonly preview?: boolean;
  readonly events?: readonly ClientLiveEvent[];
  readonly summary?: FocusSummaryResponse | null;
  readonly summaryStore?: FocusSummaryStore;
  readonly loading?: boolean;
  readonly onRefresh?: () => void;
  readonly onRefreshPlugins?: () => void | Promise<void>;
  readonly onNavigate?: (target: FocusNavigationTarget) => void;
  readonly ui?: HostUiBridge;
}

/** Desktop `settings.panel` card inside Settings -> Connections: Focus toggle, active reading engine, KPIs, and health. */
export function FocusSettingsPanel({
  plugin,
  client = null,
  preview = false,
  events,
  summary: summaryProp,
  summaryStore,
  loading: loadingProp,
  onRefresh,
  onRefreshPlugins,
  onNavigate,
  ui,
}: FocusSettingsPanelProps) {
  const { summary, loading } = useFocusSummaryState({
    summaryStore,
    summary: summaryProp,
    loading: loadingProp,
    client,
    events,
  });
  const [saved, setSaved] = useState<FocusExtractionStatusView | null>(null);
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const status =
    saved ??
    summary?.extraction ??
    (preview
      ? ({
          enabled: true,
          mode: "auto_lite",
          label: "Ember Lite",
          perceiveReady: false,
          structuredConfigured: false,
          abstainedTurns: 0,
        } satisfies FocusExtractionStatusView)
      : null);
  const enabled = status?.enabled !== false;

  const handleRefresh = (): void => {
    if (onRefreshPlugins) {
      Promise.resolve(onRefreshPlugins()).catch(() => undefined);
    }
    if (onRefresh) {
      onRefresh();
      return;
    }
    if (summaryStore && client) {
      summaryStore.refresh(client).catch(() => undefined);
    }
  };

  const handleToggle = async (next: boolean): Promise<void> => {
    const resolved = resolveFocusClient(client);
    if (preview || !resolved) {
      setSaved(status ? { ...status, enabled: next } : null);
      return;
    }
    setUpdating(true);
    setError(null);
    try {
      const config = await resolved.setConfig({ enabled: next });
      setSaved({ ...config.status, enabled: config.enabled });
      if (summaryStore && client) {
        summaryStore.refresh(client).catch(() => undefined);
      } else {
        onRefresh?.();
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to update Focus setting";
      setError(message);
      ui?.notify({ title: "Could not update Focus setting", body: message, tone: "danger" });
    } finally {
      setUpdating(false);
    }
  };

  const kpis = [
    { label: "Active / Frames", value: summary ? `${summary.activeFrames} / ${summary.totalFrames}` : "—" },
    { label: "Candidates", value: summary ? summary.totalCandidates : "—" },
    { label: "Routed Turns", value: summary ? summary.routedTurns : "—" },
    { label: "Task Syncs / Signals", value: summary ? `${summary.taskSyncs} / ${summary.signalsScored}` : "—" },
  ];

  return (
    <section
      data-testid="focus-settings-panel"
      style={{
        display: "flex",
        flexDirection: "column",
        gap: TOKENS.spaceMd,
        borderRadius: TOKENS.radiusLg,
        border: `1px solid ${TOKENS.border}`,
        backgroundColor: TOKENS.cardBg,
        padding: TOKENS.spaceLg,
        color: TOKENS.text,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: TOKENS.spaceMd, flexWrap: "wrap" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0, flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: TOKENS.spaceSm, flexWrap: "wrap" }}>
            <FocusIcon name="layers" size={16} color={TOKENS.text} />
            <h3 style={{ margin: 0, fontSize: TOKENS.titleSize, lineHeight: TOKENS.titleLine, fontWeight: 600 }}>{plugin.name}</h3>
            <FocusBadge tone={pluginHealthTone(plugin.health.status)} dot>
              {plugin.health.status}
            </FocusBadge>
            <FocusBadge tone="neutral">v{plugin.version}</FocusBadge>
          </div>
          <p style={{ margin: 0, fontSize: TOKENS.captionSize, lineHeight: TOKENS.captionLine, color: TOKENS.textMuted }}>
            {plugin.description}
          </p>
        </div>
        <FocusButton
          size="sm"
          variant="secondary"
          loading={loading}
          iconLeft={<FocusIcon name="refresh" size={13} color={TOKENS.textMuted} />}
          onClick={handleRefresh}
        >
          Refresh
        </FocusButton>
      </div>

      {plugin.health.message && (
        <div
          style={{
            borderRadius: TOKENS.radiusMd,
            border: `1px solid ${TOKENS.borderSubtle}`,
            backgroundColor: TOKENS.insetBg,
            padding: "8px 12px",
            fontSize: TOKENS.captionSize,
            lineHeight: TOKENS.captionLine,
            color: TOKENS.textMuted,
          }}
        >
          {plugin.health.message}
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(128px, 1fr))", gap: TOKENS.spaceSm }}>
        {kpis.map((item) => (
          <div
            key={item.label}
            style={{
              borderRadius: TOKENS.radiusMd,
              border: `1px solid ${TOKENS.borderSubtle}`,
              backgroundColor: TOKENS.insetBg,
              padding: 10,
            }}
          >
            <div style={{ fontSize: TOKENS.microSize, lineHeight: TOKENS.microLine, color: TOKENS.textFaint }}>{item.label}</div>
            <div
              style={{
                marginTop: 2,
                fontSize: TOKENS.bodySize,
                lineHeight: TOKENS.bodyLine,
                fontWeight: 600,
                fontVariantNumeric: "tabular-nums",
                color: TOKENS.text,
              }}
            >
              {item.value}
            </div>
          </div>
        ))}
      </div>

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          borderRadius: TOKENS.radiusMd,
          border: `1px solid ${TOKENS.borderSubtle}`,
          padding: "0 12px",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: TOKENS.spaceMd,
            padding: "10px 0",
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: TOKENS.listSize, lineHeight: TOKENS.listLine, fontWeight: 500, color: TOKENS.text }}>Focus</div>
            <div style={{ fontSize: TOKENS.captionSize, lineHeight: TOKENS.captionLine, color: TOKENS.textMuted }}>
              {!status ? "Loading…" : enabled ? `Using ${status.label}` : "Off"}
            </div>
          </div>
          <FocusSwitch
            checked={Boolean(status) && enabled}
            disabled={!status || updating}
            aria-label="Focus"
            onCheckedChange={(next) => {
              handleToggle(next).catch(() => undefined);
            }}
          />
        </div>
      </div>

      {error && (
        <p role="alert" style={{ margin: 0, fontSize: TOKENS.captionSize, lineHeight: TOKENS.captionLine, color: TOKENS.dangerText }}>
          {error}
        </p>
      )}

      {enabled && status?.hint && (
        <p
          data-testid="focus-status-hint"
          style={{ margin: 0, fontSize: TOKENS.captionSize, lineHeight: TOKENS.captionLine, color: TOKENS.warnText }}
        >
          {status.hint}
        </p>
      )}

      <button
        type="button"
        onClick={() => {
          markBuiltinAiReveal();
          onNavigate?.({ kind: "settings", pane: "privacy", reveal: "builtin-ai" });
        }}
        style={{
          alignSelf: "flex-start",
          padding: 0,
          border: "none",
          background: "transparent",
          fontSize: TOKENS.captionSize,
          lineHeight: TOKENS.captionLine,
          color: TOKENS.textMuted,
          cursor: "pointer",
          textDecoration: "underline",
          textUnderlineOffset: 2,
        }}
      >
        {builtinAiLinkLabel}
      </button>

      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
        {(plugin.uiSlots ?? []).map((slot) => (
          <FocusBadge key={slot.slotId} tone="neutral" variant="outline">
            {slot.slot}
          </FocusBadge>
        ))}
        {summary?.lastRouteDecision && <FocusBadge tone="accent">{`Last route: ${summary.lastRouteDecision}`}</FocusBadge>}
      </div>
    </section>
  );
}

export default FocusSettingsPanel;
