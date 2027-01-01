import { useState } from "react";
import type { LivePlanItem } from "@opensecond/api-types";
import {
  resolveTasksMobileTheme,
  triggerHostHaptic,
  useOptionalTasksMobileHost,
  type TasksMobileHostBridge,
  type TasksMobileUiKit,
} from "../host.js";

/** Summarized progress metrics for the bottom-docked live plan card. */
export interface PlanDockSummary {
  readonly done: number;
  readonly total: number;
  readonly activeLabel: string;
  readonly allDone: boolean;
}

/** Summarizes `LivePlanItem[]` into counts and the active item title for [`LivePlanDock`]. */
export function summarizePlanDock(items: readonly LivePlanItem[] | undefined): PlanDockSummary | null {
  if (!items || items.length === 0) return null;
  const total = items.length;
  const done = items.filter((i) => i.status === "done" || i.status === "skipped").length;
  const active = items.find((i) => i.status === "in_progress");
  const nextPending = items.find((i) => i.status === "pending");
  const allDone = done === total && !active;
  const activeLabel = allDone
    ? `All ${total} steps complete`
    : (active?.activeLabel ?? active?.title ?? nextPending?.title ?? items[0]?.title ?? "");
  return { done, total, activeLabel, allDone };
}

/** Formats the plan dock header line (`Plan · 4 of 5 steps` or `Plan · all 5 steps done`). */
export function planHeading(summary: Pick<PlanDockSummary, "done" | "total" | "allDone">): string {
  const unit = summary.total === 1 ? "step" : "steps";
  if (summary.allDone) return `Plan · all ${summary.total} ${unit} done`;
  return `Plan · ${summary.done} of ${summary.total} ${unit}`;
}

/** Formats the trailing status word for a failed or skipped step. */
export function planRowMeta(item: Pick<LivePlanItem, "status">): string | null {
  if (item.status === "failed") return "Stopped";
  if (item.status === "skipped") return "Skipped";
  return null;
}

/** Props for [`LivePlanDock`]. */
export interface LivePlanDockProps {
  readonly items: readonly LivePlanItem[];
  readonly host?: TasksMobileHostBridge;
  readonly ui?: TasksMobileUiKit;
  readonly onStop?: () => void;
}

/**
 * Live turn plan docked above the composer when a turn emits structured steps:
 * expandable chevron header, Stop button while running, progress bar, and ticked/active/pending rows.
 */
export function LivePlanDock({ items, host: hostOverride, ui: uiProp, onStop }: LivePlanDockProps) {
  const host = useOptionalTasksMobileHost(hostOverride);
  const ui = uiProp ?? host?.ui;
  const [expanded, setExpanded] = useState(false);

  const summary = summarizePlanDock(items);
  if (!ui || !summary) return null;
  const theme = resolveTasksMobileTheme(ui.theme);

  const active = items.find((i) => i.status === "in_progress") ?? items.find((i) => i.status === "pending");
  const shown = expanded ? items : active ? [active] : [];
  const pct = summary.total > 0 ? Math.round((summary.done / summary.total) * 100) : 0;

  return (
    <ui.Card
      testID="live-plan"
      style={{
        paddingTop: 13,
        paddingBottom: 6,
        paddingHorizontal: 16,
        borderRadius: 24,
        borderWidth: 1,
        borderColor: theme.colors.borderDefault,
        backgroundColor: theme.colors.surface,
      }}
    >
      <ui.View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <ui.Pressable
          onPress={() => {
            if (host) triggerHostHaptic(host, "select");
            setExpanded((was) => !was);
          }}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          accessibilityLabel={`Plan, ${summary.done} of ${summary.total} done, ${summary.activeLabel}`}
          style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 7, minHeight: 34 }}
        >
          <ui.Icon name={expanded ? "chevron-down" : "chevron-forward"} size={16} color={theme.colors.text} />
          <ui.Text numberOfLines={1} style={{ flexShrink: 1, fontSize: 16, lineHeight: 21, fontWeight: "600", color: theme.colors.text }}>
            {planHeading(summary)}
          </ui.Text>
        </ui.Pressable>

        {onStop && !summary.allDone ? (
          <ui.Pressable
            testID="live-plan-stop"
            onPress={onStop}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel="Stop run"
            style={({ pressed }) => ({
              height: 34,
              paddingLeft: 12,
              paddingRight: 14,
              borderRadius: theme.radius.pill,
              borderWidth: 1,
              borderColor: theme.colors.borderHeavy,
              backgroundColor: theme.colors.surfaceL2,
              flexDirection: "row",
              alignItems: "center",
              gap: 7,
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <ui.View style={{ width: 9, height: 9, borderRadius: 3, backgroundColor: theme.colors.text }} />
            <ui.Text style={{ fontSize: 14, lineHeight: 18, fontWeight: "600", color: theme.colors.text }}>Stop</ui.Text>
          </ui.Pressable>
        ) : null}
      </ui.View>

      <ui.View
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: summary.total, now: summary.done }}
        style={{
          height: 4,
          borderRadius: 9,
          marginTop: 10,
          marginBottom: 8,
          overflow: "hidden",
          backgroundColor: theme.warm.track,
        }}
      >
        <ui.View style={{ height: "100%", width: `${pct}%`, borderRadius: 9, backgroundColor: theme.warm.work }} />
      </ui.View>

      {shown.length > 0 ? (
        <ui.View accessibilityRole="list">
          {shown.map((item) => {
            const done = item.status === "done";
            const isActive = item.status === "in_progress";
            const failed = item.status === "failed";
            const skipped = item.status === "skipped";
            const meta = planRowMeta(item);

            return (
              <ui.View key={item.id} style={{ flexDirection: "row", alignItems: "center", gap: 11, minHeight: 34 }}>
                {done ? (
                  <ui.View
                    style={{
                      width: 20,
                      height: 20,
                      borderRadius: 10,
                      alignItems: "center",
                      justifyContent: "center",
                      backgroundColor: theme.colors.surfaceL2,
                    }}
                  >
                    <ui.Icon name="checkmark" size={12} color={theme.colors.statusSuccess} />
                  </ui.View>
                ) : isActive ? (
                  <ui.View
                    style={{
                      width: 20,
                      height: 20,
                      borderRadius: 10,
                      borderWidth: 2,
                      borderColor: theme.warm.work,
                    }}
                  />
                ) : failed ? (
                  <ui.View
                    style={{
                      width: 20,
                      height: 20,
                      borderRadius: 10,
                      alignItems: "center",
                      justifyContent: "center",
                      backgroundColor: theme.colors.statusErrorBg,
                    }}
                  >
                    <ui.Text style={{ fontSize: 12, lineHeight: 14, fontWeight: "700", color: theme.colors.danger }}>!</ui.Text>
                  </ui.View>
                ) : (
                  <ui.View
                    style={{
                      width: 20,
                      height: 20,
                      borderRadius: 10,
                      borderWidth: 2,
                      borderColor: theme.colors.borderHeavy,
                    }}
                  />
                )}
                <ui.Text
                  numberOfLines={1}
                  style={{
                    flex: 1,
                    fontSize: 15,
                    lineHeight: 20,
                    fontWeight: isActive ? "600" : "400",
                    textDecorationLine: skipped ? "line-through" : "none",
                    color: isActive ? theme.colors.text : theme.colors.textSecondary,
                  }}
                >
                  {isActive ? (item.activeLabel ?? item.title) : item.title}
                </ui.Text>
                {meta ? (
                  <ui.Text style={{ fontSize: 13, lineHeight: 18, color: failed ? theme.colors.danger : theme.colors.textTertiary }}>
                    {meta}
                  </ui.Text>
                ) : null}
              </ui.View>
            );
          })}
        </ui.View>
      ) : null}
    </ui.Card>
  );
}

export default LivePlanDock;
