import { useState } from "react";
import type { MemoryCueView, MemorySummaryResponse } from "@opensecond/api-types";
import type { ClientLiveEvent } from "@opensecond/client-kernel/host";
import {
  filterVisibleMemoryCues,
  formatMemoryCueSubtitle,
  formatMemoryOpenConflictsLabel,
  formatMemoryRetentionAlertLabel,
  formatMemorySidebarEmptyLabel,
  hasMemoryCognitionAlerts,
} from "../model.js";
import type { MemorySummaryStore } from "../store.js";
import {
  MemoryBadge,
  MemoryIcon,
  TOKENS,
  useMemorySummaryState,
  type MemoryClientLike,
  type MemoryNavigationTarget,
} from "./primitives.js";

/** Derived view model for the Memory sidebar cues section. */
export interface MemorySidebarViewModel {
  readonly visibleCues: readonly MemoryCueView[];
  readonly totalBadge: number | undefined;
  readonly openConflicts: number;
  readonly dueItems: number;
  readonly belowItems: number;
  readonly superseded: number;
  readonly hasAlerts: boolean;
  readonly emptyLabel: string;
}

/** Computes visible cues (capped at 4), badge count, alerts, and empty label for the active Space. */
export function deriveMemorySidebarModel(summary: MemorySummaryResponse | null, activeSpaceId?: number | null): MemorySidebarViewModel {
  const allVisible = filterVisibleMemoryCues(summary?.activeCues ?? [], activeSpaceId);
  return {
    visibleCues: allVisible.slice(0, 4),
    totalBadge: allVisible.length > 0 ? allVisible.length : undefined,
    openConflicts: summary?.cognition?.openConflicts ?? 0,
    dueItems: summary?.mnemonic?.dueItems ?? 0,
    belowItems: summary?.mnemonic?.belowThresholdItems ?? 0,
    superseded: summary?.facts.superseded ?? 0,
    hasAlerts: hasMemoryCognitionAlerts(summary),
    emptyLabel: formatMemorySidebarEmptyLabel(summary),
  };
}

/** Props for the Desktop `sidebar.section` Memory cues list. */
export interface MemorySidebarSectionProps {
  readonly summaryStore?: MemorySummaryStore;
  readonly summary?: MemorySummaryResponse | null;
  readonly client?: MemoryClientLike | null;
  readonly activeSpaceId?: number | null;
  readonly events?: readonly ClientLiveEvent[];
  readonly onNavigate?: (target: MemoryNavigationTarget) => void;
}

/** Desktop `sidebar.section` component showing active pinned memory cues and cognition alerts. */
export function MemorySidebarSection({
  summaryStore,
  summary: summaryProp,
  client = null,
  activeSpaceId = null,
  events,
  onNavigate,
}: MemorySidebarSectionProps) {
  const { summary } = useMemorySummaryState({ summaryStore, summary: summaryProp, client, events });
  const model = deriveMemorySidebarModel(summary, activeSpaceId);
  const [userExpanded, setUserExpanded] = useState<boolean | null>(null);
  const expanded = userExpanded ?? model.visibleCues.length > 0;

  return (
    <section data-testid="memory-sidebar-section" style={{ display: "flex", flexDirection: "column", gap: 4, color: TOKENS.text }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6, padding: "4px 8px" }}>
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setUserExpanded(!expanded)}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 4,
            flex: 1,
            minWidth: 0,
            padding: 0,
            border: "none",
            background: "transparent",
            fontSize: TOKENS.microSize,
            lineHeight: TOKENS.microLine,
            fontWeight: 600,
            textTransform: "uppercase",
            letterSpacing: "0.05em",
            color: TOKENS.textFaint,
            cursor: "pointer",
            textAlign: "left",
          }}
        >
          <MemoryIcon name={expanded ? "chevron-down" : "chevron-right"} size={12} color={TOKENS.textFaint} />
          <span>Memory Cues</span>
          {model.totalBadge !== undefined && <MemoryBadge tone="neutral">{model.totalBadge}</MemoryBadge>}
        </button>
        <button
          type="button"
          onClick={() => onNavigate?.({ kind: "settings", pane: "connections" })}
          style={{
            padding: 0,
            border: "none",
            background: "transparent",
            fontSize: TOKENS.microSize,
            lineHeight: TOKENS.microLine,
            fontWeight: 500,
            color: TOKENS.text,
            cursor: "pointer",
          }}
        >
          Manage
        </button>
      </div>

      {expanded && (
        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          {model.hasAlerts && (
            <div
              data-testid="memory-sidebar-cognition-alerts"
              style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 4, padding: "0 10px 6px" }}
            >
              {model.openConflicts > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigate?.({ kind: "settings", pane: "connections", pluginId: "memory" })}
                  style={{ padding: 0, border: "none", background: "transparent", cursor: "pointer" }}
                >
                  <MemoryBadge tone="warn">{formatMemoryOpenConflictsLabel(model.openConflicts)}</MemoryBadge>
                </button>
              )}
              {(model.dueItems > 0 || model.belowItems > 0) && (
                <button
                  type="button"
                  onClick={() => onNavigate?.({ kind: "settings", pane: "connections", pluginId: "memory" })}
                  style={{ padding: 0, border: "none", background: "transparent", cursor: "pointer" }}
                >
                  <MemoryBadge tone="neutral">
                    {formatMemoryRetentionAlertLabel({ dueItems: model.dueItems, belowThresholdItems: model.belowItems })}
                  </MemoryBadge>
                </button>
              )}
              {model.superseded > 0 && (
                <span style={{ fontSize: TOKENS.microSize, color: TOKENS.textFaint }}>{`${model.superseded} superseded`}</span>
              )}
            </div>
          )}

          {model.visibleCues.length > 0 ? (
            model.visibleCues.map((cue) => (
              <button
                key={cue.cueId}
                type="button"
                data-testid={`memory-sidebar-cue-${cue.cueId}`}
                onClick={() => {
                  if (cue.roomId) {
                    onNavigate?.({ kind: "room", roomId: cue.roomId });
                  } else {
                    onNavigate?.({ kind: "settings", pane: "connections" });
                  }
                }}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: TOKENS.spaceSm,
                  width: "100%",
                  padding: "6px 10px",
                  borderRadius: TOKENS.radiusSm,
                  border: "none",
                  backgroundColor: "transparent",
                  color: TOKENS.text,
                  textAlign: "left",
                  cursor: "pointer",
                }}
              >
                <MemoryIcon name="bookmark" size={14} color={TOKENS.text} />
                <div style={{ display: "flex", flexDirection: "column", minWidth: 0, flex: 1 }}>
                  <span
                    style={{
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                      fontSize: TOKENS.captionSize,
                      lineHeight: TOKENS.captionLine,
                      fontWeight: 500,
                      color: TOKENS.text,
                    }}
                  >
                    {cue.title}
                  </span>
                  <span
                    style={{
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                      fontSize: TOKENS.microSize,
                      lineHeight: TOKENS.microLine,
                      color: TOKENS.textFaint,
                    }}
                  >
                    {formatMemoryCueSubtitle(cue)}
                  </span>
                </div>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 4, flexShrink: 0 }}>
                  {cue.shared && <MemoryBadge tone="neutral">Shared</MemoryBadge>}
                  <MemoryBadge tone="neutral" variant="outline">{`p${cue.priority}`}</MemoryBadge>
                </span>
              </button>
            ))
          ) : (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "flex-start",
                gap: 6,
                padding: "6px 10px",
                fontSize: TOKENS.captionSize,
                lineHeight: TOKENS.captionLine,
                color: TOKENS.textFaint,
              }}
            >
              <span>{model.emptyLabel}</span>
              {summary && (
                <button
                  type="button"
                  data-testid="memory-sidebar-empty-action"
                  onClick={() => onNavigate?.({ kind: "settings", pane: "connections", pluginId: "memory" })}
                  style={{
                    padding: 0,
                    border: "none",
                    background: "transparent",
                    fontSize: TOKENS.microSize,
                    lineHeight: TOKENS.microLine,
                    fontWeight: 500,
                    color: TOKENS.text,
                    cursor: "pointer",
                  }}
                >
                  Manage memory
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

export default MemorySidebarSection;
