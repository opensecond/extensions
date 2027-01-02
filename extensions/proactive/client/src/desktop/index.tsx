import type { ReactElement } from "react";
import type { ProactiveStatusView, ProactiveTimelineEntry } from "../model.js";

/** Props accepted by the colocated Desktop Proactive overview panel. */
export interface ProactiveDesktopPanelProps {
  readonly status: ProactiveStatusView | null;
  readonly timeline: readonly ProactiveTimelineEntry[];
  readonly onToggleEnabled?: (enabled: boolean) => void;
}

/** Lightweight Desktop React surface for `opensecond-plugin-proactive`. */
export function ProactiveDesktopPanel({ status, timeline, onToggleEnabled }: ProactiveDesktopPanelProps): ReactElement {
  const enabled = status?.proactive_enabled ?? false;
  return (
    <section data-testid="ext-proactive-desktop-panel">
      <header>
        <h2>Proactive Engine</h2>
        <button
          type="button"
          onClick={() => {
            onToggleEnabled?.(!enabled);
          }}
        >
          {enabled ? "Turn Proactive OFF" : "Turn Proactive ON"}
        </button>
      </header>
      <p>
        {enabled ? "Active" : "Switched OFF"} · Dispatches: {status?.recent_dispatches ?? 0} · Suppressed:{" "}
        {status?.recent_suppressions ?? 0}
      </p>
      <ul>
        {timeline.map((entry) => (
          <li key={entry.id}>
            <strong>{entry.title}</strong> ({entry.source}) — {entry.rationale}
          </li>
        ))}
      </ul>
    </section>
  );
}
