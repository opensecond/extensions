import { useState } from "react";
import type {
  MemoryConfigUpdateRequest,
  MemoryProfileResponse,
  MemorySummaryResponse,
  PluginDescriptor,
  SpaceView,
} from "@opensecond/api-types";
import type { ClientLiveEvent, HostUiBridge } from "@opensecond/client-kernel/host";
import { formatMemoryActiveCuesKpi, formatMemoryFactsKpi, formatMemoryLearningKpi } from "../model.js";
import type { MemorySummaryStore } from "../store.js";
import { MemoryCognitionPanel, type MemoryCognitionTab } from "./MemoryCognitionPanel.js";
import {
  MemoryBadge,
  MemoryButton,
  MemoryIcon,
  MemorySegmentedControl,
  MemorySelect,
  MemorySwitch,
  TOKENS,
  isHostHttpClient,
  pluginHealthTone,
  resolveMemoryClient,
  useMemorySummaryState,
  type MemoryBadgeTone,
  type MemoryClientLike,
  type MemoryNavigationTarget,
} from "./primitives.js";

/** Filters out the Personal Space and Agent Spaces for the Space filter dropdown. */
export function getNonAgentSpaces(spaces: readonly SpaceView[]): SpaceView[] {
  return spaces.filter((space) => space.id !== 1 && space.kind !== "agent");
}

/** Builds dropdown options for the Space filter when non-agent shared Spaces exist. */
export function buildMemorySpaceOptions(spaces: readonly SpaceView[]): { value: string; label: string }[] {
  return [
    { value: "", label: "All Spaces" },
    { value: "1", label: "Personal Space" },
    ...getNonAgentSpaces(spaces).map((space) => ({ value: String(space.id), label: space.name })),
  ];
}

/** Builds the 4 KPI tiles shown in Memory settings. */
export function buildMemorySettingsKpis(summary: MemorySummaryResponse | null): { label: string; value: string | number }[] {
  return [
    { label: "Confirmed Facts", value: summary ? formatMemoryFactsKpi(summary.facts) : "—" },
    { label: "Learning Rules", value: summary ? formatMemoryLearningKpi(summary.learning) : "—" },
    { label: "Recall Index", value: summary ? summary.recall.indexedDocs : "—" },
    { label: "Active Cues", value: summary ? formatMemoryActiveCuesKpi(summary) : "—" },
  ];
}

/** Builds footer summary badges reflecting budget, conflicts, graph size, and FSRS-5 due counts. */
export function buildMemorySettingsBadges(summary: MemorySummaryResponse | null): { key: string; label: string; tone: MemoryBadgeTone }[] {
  if (!summary) return [];
  const cognition = summary.cognition;
  const mnemonic = summary.mnemonic;
  return [
    { key: "budget", label: `Budget: ${summary.config.contextTokenBudget} tok`, tone: "accent" },
    ...(summary.facts.pending > 0 ? [{ key: "pending", label: `Pending facts: ${summary.facts.pending}`, tone: "warn" as const }] : []),
    ...(summary.facts.tombstones > 0
      ? [{ key: "tombstones", label: `Forgotten: ${summary.facts.tombstones}`, tone: "neutral" as const }]
      : []),
    ...((summary.facts.superseded ?? 0) > 0
      ? [{ key: "superseded", label: `Superseded: ${summary.facts.superseded}`, tone: "neutral" as const }]
      : []),
    ...(cognition && cognition.openConflicts > 0
      ? [{ key: "conflicts", label: `Open conflicts: ${cognition.openConflicts}`, tone: "warn" as const }]
      : []),
    ...(mnemonic
      ? [{ key: "concepts", label: `Concepts: ${mnemonic.concepts} · Links: ${mnemonic.links}`, tone: "neutral" as const }]
      : []),
    ...(mnemonic && mnemonic.dueItems > 0 ? [{ key: "due", label: `FSRS-5 due: ${mnemonic.dueItems}`, tone: "warn" as const }] : []),
    ...(mnemonic?.hasPrerequisiteCycle ? [{ key: "cycle", label: "Prerequisite cycle", tone: "danger" as const }] : []),
  ];
}

/** Props for the Desktop `settings.panel` Memory & Cognition card. */
export interface MemorySettingsPanelProps {
  readonly plugin: PluginDescriptor;
  readonly client?: MemoryClientLike | null;
  readonly summaryStore?: MemorySummaryStore;
  readonly summary?: MemorySummaryResponse | null;
  readonly loading?: boolean;
  readonly spaces?: readonly SpaceView[];
  readonly events?: readonly ClientLiveEvent[];
  readonly onRefresh?: () => void;
  readonly onRefreshPlugins?: () => void | Promise<void>;
  readonly onNavigate?: (target: MemoryNavigationTarget) => void;
  readonly ui?: HostUiBridge;
}

/** Desktop `settings.panel` card inside Settings -> Connections displaying Memory & Cognition controls. */
export function MemorySettingsPanel({
  plugin,
  client = null,
  summaryStore,
  summary: summaryProp,
  loading: loadingProp,
  spaces = [],
  events,
  onRefresh,
  onRefreshPlugins,
  ui,
}: MemorySettingsPanelProps) {
  const { summary, loading } = useMemorySummaryState({
    summaryStore,
    summary: summaryProp,
    loading: loadingProp,
    client,
    events,
  });
  const [previewing, setPreviewing] = useState(false);
  const [profilePreview, setProfilePreview] = useState<MemoryProfileResponse | null>(null);
  const [spaceFilter, setSpaceFilter] = useState("");
  const [activeTab, setActiveTab] = useState<MemoryCognitionTab | "">("");
  const [updatingKey, setUpdatingKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const resolvedClient = resolveMemoryClient(client);
  const numericSpaceId = spaceFilter ? Number(spaceFilter) : undefined;
  const nonAgentSpaces = getNonAgentSpaces(spaces);

  const triggerRefresh = (): void => {
    if (onRefresh) {
      onRefresh();
      return;
    }
    if (summaryStore) {
      summaryStore.refresh(isHostHttpClient(client) ? client : undefined).catch(() => undefined);
    }
  };

  const applyConfigToggle = async (key: string, patch: MemoryConfigUpdateRequest): Promise<void> => {
    if (!resolvedClient) return;
    setUpdatingKey(key);
    setError(null);
    try {
      const updated = await resolvedClient.updateConfig(patch);
      summaryStore?.setConfig(updated);
      triggerRefresh();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to update Memory setting";
      setError(message);
      ui?.notify({ title: "Could not update Memory setting", body: message, tone: "danger" });
    } finally {
      setUpdatingKey(null);
    }
  };

  const handlePreviewProfile = async (): Promise<void> => {
    if (!resolvedClient) return;
    setPreviewing(true);
    setError(null);
    try {
      setProfilePreview(
        await resolvedClient.getProfile({
          persistSnapshot: false,
          ...(numericSpaceId !== undefined ? { spaceId: numericSpaceId } : {}),
        }),
      );
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Could not preview Memory profile";
      setError(message);
      ui?.notify({ title: "Could not preview profile", body: message, tone: "danger" });
    } finally {
      setPreviewing(false);
    }
  };

  const toggles = [
    {
      key: "turnContext",
      label: "Turn-context injection",
      description: "Inject active memory cues and matched facts cleanly within the turn budget.",
      checked: summary?.config.turnContextEnabled ?? true,
      patch: (turnContextEnabled: boolean): MemoryConfigUpdateRequest => ({ turnContextEnabled }),
    },
    {
      key: "afterTurn",
      label: "After-turn observation",
      description: "Record turn summaries and correction signals without blocking turn delivery.",
      checked: summary?.config.afterTurnLearningEnabled ?? true,
      patch: (afterTurnLearningEnabled: boolean): MemoryConfigUpdateRequest => ({ afterTurnLearningEnabled }),
    },
    {
      key: "signalObs",
      label: "Inbound signal tracking",
      description: "Refresh fact cache on fact updates and log high-urgency memory signals.",
      checked: summary?.config.signalObservationEnabled ?? true,
      patch: (signalObservationEnabled: boolean): MemoryConfigUpdateRequest => ({ signalObservationEnabled }),
    },
    {
      key: "autoMatch",
      label: "Auto-match confirmed facts",
      description: "Match confirmed, non-sensitive facts by title or keywords on turn start.",
      checked: summary?.config.autoMatchFacts ?? true,
      patch: (autoMatchFacts: boolean): MemoryConfigUpdateRequest => ({ autoMatchFacts }),
    },
    ...(summary?.config.autoMatchEpisodes !== undefined
      ? [
          {
            key: "autoMatchEpisodes",
            label: "Auto-match past episodes",
            description: "Recall relevant excerpts from prior rooms and sessions on turn start.",
            checked: summary.config.autoMatchEpisodes,
            patch: (autoMatchEpisodes: boolean): MemoryConfigUpdateRequest => ({ autoMatchEpisodes }),
          },
        ]
      : []),
  ];

  const kpis = buildMemorySettingsKpis(summary);
  const badges = buildMemorySettingsBadges(summary);

  return (
    <section
      data-testid="memory-settings-panel"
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
            <MemoryIcon name="layers" size={16} color={TOKENS.text} />
            <h3 style={{ margin: 0, fontSize: TOKENS.titleSize, lineHeight: TOKENS.titleLine, fontWeight: 600 }}>{plugin.name}</h3>
            <MemoryBadge tone={pluginHealthTone(plugin.health.status)} dot>
              {plugin.health.status}
            </MemoryBadge>
            <MemoryBadge tone="neutral">v{plugin.version}</MemoryBadge>
          </div>
          <p style={{ margin: 0, fontSize: TOKENS.captionSize, lineHeight: TOKENS.captionLine, color: TOKENS.textMuted }}>
            {plugin.description}
          </p>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: TOKENS.spaceSm, flexShrink: 0 }}>
          {nonAgentSpaces.length > 0 && (
            <div data-testid="memory-space-select" style={{ width: 144 }}>
              <MemorySelect
                aria-label="Filter by Space"
                value={spaceFilter}
                onChange={setSpaceFilter}
                options={buildMemorySpaceOptions(spaces)}
              />
            </div>
          )}
          <MemoryButton
            size="sm"
            variant="secondary"
            loading={previewing}
            disabled={!resolvedClient}
            iconLeft={<MemoryIcon name="file-search" size={14} color={TOKENS.textMuted} />}
            onClick={() => {
              handlePreviewProfile().catch(() => undefined);
            }}
          >
            Preview profile
          </MemoryButton>
          <MemoryButton
            size="sm"
            variant="secondary"
            loading={loading}
            iconLeft={<MemoryIcon name="refresh" size={13} color={TOKENS.textMuted} />}
            onClick={() => {
              if (onRefreshPlugins) {
                Promise.resolve(onRefreshPlugins()).catch(() => undefined);
              }
              triggerRefresh();
            }}
          >
            Refresh
          </MemoryButton>
        </div>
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
        {toggles.map((item, idx) => (
          <div
            key={item.key}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: TOKENS.spaceMd,
              padding: "10px 0",
              borderTop: idx > 0 ? `1px solid ${TOKENS.borderSubtle}` : "none",
            }}
          >
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: TOKENS.listSize, lineHeight: TOKENS.listLine, fontWeight: 500, color: TOKENS.text }}>
                {item.label}
              </div>
              <div style={{ fontSize: TOKENS.captionSize, lineHeight: TOKENS.captionLine, color: TOKENS.textMuted }}>
                {item.description}
              </div>
            </div>
            <MemorySwitch
              checked={item.checked}
              disabled={!resolvedClient || !summary || updatingKey === item.key}
              aria-label={item.label}
              onCheckedChange={(next) => {
                applyConfigToggle(item.key, item.patch(next)).catch(() => undefined);
              }}
            />
          </div>
        ))}
      </div>

      {error && (
        <p role="alert" style={{ margin: 0, fontSize: TOKENS.captionSize, lineHeight: TOKENS.captionLine, color: TOKENS.dangerText }}>
          {error}
        </p>
      )}

      {profilePreview && (
        <div
          data-testid="memory-profile-preview"
          style={{
            borderRadius: TOKENS.radiusMd,
            border: `1px solid ${TOKENS.borderSubtle}`,
            backgroundColor: TOKENS.insetBg,
            padding: 10,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: TOKENS.spaceSm }}>
            <span style={{ fontSize: TOKENS.captionSize, fontWeight: 600, color: TOKENS.text }}>
              {`Owner Profile (${profilePreview.day})`}
            </span>
            <MemoryBadge tone="accent">{`${profilePreview.estimatedTokens} tok`}</MemoryBadge>
          </div>
          <pre
            style={{
              margin: "6px 0 0",
              maxHeight: 144,
              overflow: "auto",
              whiteSpace: "pre-wrap",
              fontSize: TOKENS.captionSize,
              lineHeight: 1.5,
              color: TOKENS.textMuted,
              fontFamily: TOKENS.fontMono,
            }}
          >
            {profilePreview.profileMarkdown || "No eligible facts yet."}
          </pre>
        </div>
      )}

      {resolvedClient && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 10,
            borderTop: `1px solid ${TOKENS.borderSubtle}`,
            paddingTop: TOKENS.spaceMd,
          }}
        >
          <div data-testid="memory-cognition-tabs" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: TOKENS.spaceSm }}>
            <MemorySegmentedControl<MemoryCognitionTab | "">
              aria-label="Inspect Memory & Cognition"
              value={activeTab}
              onChange={setActiveTab}
              options={[
                { value: "", label: "Summary" },
                { value: "grounding", label: "Grounding & Revisions" },
                { value: "graph", label: "Concept Graph" },
                { value: "retention", label: "FSRS-5 Retention" },
              ]}
            />
          </div>
          {activeTab && (
            <MemoryCognitionPanel
              tab={activeTab}
              client={resolvedClient}
              spaceId={numericSpaceId}
              spaces={spaces}
              onMutated={triggerRefresh}
              ui={ui}
            />
          )}
        </div>
      )}

      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
        {(plugin.uiSlots ?? []).map((slot) => (
          <MemoryBadge key={slot.slotId} tone="neutral" variant="outline">
            {slot.slot}
          </MemoryBadge>
        ))}
        {badges.map((badge) => (
          <MemoryBadge key={badge.key} tone={badge.tone}>
            {badge.label}
          </MemoryBadge>
        ))}
      </div>
    </section>
  );
}

export default MemorySettingsPanel;
