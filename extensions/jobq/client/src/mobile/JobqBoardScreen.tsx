import type { HostHttpClient } from "@opensecond/client-kernel";
import { useCallback, useEffect, useMemo, useState } from "react";
import { createJobqClient } from "../api.js";
import { formatCoresHeld, formatOutcome, formatSummaryLine, formatWaitingPlan } from "../format.js";
import type { JobqStateResponse, MachineTileDto } from "../model.js";
import type { JobqMobileUiKit } from "./types.js";

/** Props injected by the Mobile shell into the Job Queue screen. */
export interface JobqBoardScreenProps {
  readonly http: HostHttpClient;
  readonly ui: JobqMobileUiKit;
}

/** Platform-neutral Mobile Job Queue screen rendered through injected native UI primitives. */
export function JobqBoardScreen({ http, ui }: JobqBoardScreenProps) {
  const { ScrollView, View, Text, Card, Chip, Button, theme } = ui;
  const { spacing } = theme;
  const client = useMemo(() => createJobqClient(http), [http]);
  const [state, setState] = useState<JobqStateResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedJobLog, setSelectedJobLog] = useState<{ readonly id: string; readonly text: string } | null>(null);
  const [expandedJobId, setExpandedJobId] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const next = await client.getState(true);
      setState(next);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, [client]);

  useEffect(() => {
    refresh().catch(() => undefined);
  }, [refresh]);

  const toggleMachine = useCallback(
    async (machine: MachineTileDto) => {
      await client.patchMachine(machine.machine, { enabled: !machine.enabled });
      await refresh();
    },
    [client, refresh],
  );

  const toggleLane = useCallback(
    async (lane: string, paused: boolean) => {
      await client.patchLane(lane, !paused);
      await refresh();
    },
    [client, refresh],
  );

  const openLog = useCallback(
    async (jobId: string) => {
      const res = await client.getLog(jobId);
      setSelectedJobLog({ id: jobId, text: res.log || "(no output yet)" });
    },
    [client],
  );

  const cancelJob = useCallback(
    async (jobId: string) => {
      await client.cancelJob(jobId);
      await refresh();
    },
    [client, refresh],
  );

  return (
    <ScrollView contentContainerStyle={{ padding: spacing.md, gap: spacing.md }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <View style={{ flex: 1 }}>
          <Text variant="title">Job Queue</Text>
          <Text variant="caption" tone="secondary">
            {state ? formatSummaryLine(state.summary) : "Loading…"}
          </Text>
        </View>
        <Button
          label="Refresh"
          variant="secondary"
          onPress={() => {
            refresh().catch(() => undefined);
          }}
        />
      </View>

      {error ? <Text tone="error">{error}</Text> : null}

      <View style={{ gap: spacing.sm }}>
        <Text variant="headline">Machines</Text>
        {(state?.machines ?? []).map((m) => {
          const cores = formatCoresHeld(m);
          return (
            <Card key={m.machine} testID={`jobq-mobile-machine-${m.machine}`}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <View style={{ flex: 1 }}>
                  <Text variant="headline">{m.place || m.machine}</Text>
                  <Text variant="caption" tone={cores.over ? "warn" : "secondary"}>
                    {`${m.online ? "online" : "offline"} · ${cores.label}`}
                  </Text>
                </View>
                <Button
                  label={m.enabled ? "On" : "Off"}
                  variant={m.enabled ? "primary" : "secondary"}
                  onPress={() => {
                    toggleMachine(m).catch(() => undefined);
                  }}
                />
              </View>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }}>
                {m.capabilities
                  .filter((c) => !c.startsWith("os:") && !c.startsWith("arch:"))
                  .map((cap) => (
                    <Chip key={cap} label={cap} tone="muted" />
                  ))}
              </View>
            </Card>
          );
        })}
      </View>

      {(state?.lanes.length ?? 0) > 0 ? (
        <View style={{ gap: spacing.xs }}>
          <Text variant="headline">Lanes</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }}>
            {(state?.lanes ?? []).map((l) => (
              <Chip
                key={l.lane}
                label={`${l.lane} (${l.running}/${l.waiting}) · ${l.paused ? "Paused" : "Active"}`}
                tone={l.paused ? "warn" : "default"}
                onPress={() => {
                  toggleLane(l.lane, l.paused).catch(() => undefined);
                }}
              />
            ))}
          </View>
        </View>
      ) : null}

      <View style={{ gap: spacing.sm }}>
        <Text variant="headline">{`Running (${state?.running.length ?? 0})`}</Text>
        {(state?.running ?? []).map((job) => (
          <Card key={job.id}>
            <Text variant="headline">{job.title}</Text>
            <Text variant="caption" tone="secondary">
              {`${job.machine ?? "–"} · ${job.lane} · ${job.coresReserved}c`}
            </Text>
            <View style={{ flexDirection: "row", gap: spacing.sm }}>
              <Button
                label="Log"
                variant="secondary"
                onPress={() => {
                  openLog(job.id).catch(() => undefined);
                }}
              />
              <Button
                label="Cancel"
                variant="danger"
                onPress={() => {
                  cancelJob(job.id).catch(() => undefined);
                }}
              />
            </View>
          </Card>
        ))}
      </View>

      <View style={{ gap: spacing.sm }}>
        <Text variant="headline">{`Waiting (${state?.waiting.length ?? 0})`}</Text>
        {(state?.waiting ?? []).map((job) => (
          <Card key={job.id}>
            <Text variant="headline">{job.title}</Text>
            <Text variant="caption" tone="secondary">
              {`${formatWaitingPlan(job)} · ${job.whyNotNow ?? "starting"}`}
            </Text>
            <View style={{ flexDirection: "row", gap: spacing.sm }}>
              {job.whyNotElsewhere.length > 0 ? (
                <Button
                  label={expandedJobId === job.id ? "Hide why" : "Why?"}
                  variant="secondary"
                  onPress={() => setExpandedJobId((cur) => (cur === job.id ? null : job.id))}
                />
              ) : null}
              <Button
                label="Cancel"
                variant="danger"
                onPress={() => {
                  cancelJob(job.id).catch(() => undefined);
                }}
              />
            </View>
            {expandedJobId === job.id ? (
              <View style={{ gap: spacing.xs }}>
                {job.whyNotElsewhere.map((b, idx) => (
                  <Text key={`${b.machine}-${idx}`} variant="caption" tone="secondary">
                    {`${b.machine}: ${b.reason}`}
                  </Text>
                ))}
              </View>
            ) : null}
          </Card>
        ))}
      </View>

      {selectedJobLog ? (
        <Card testID="jobq-mobile-log">
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text variant="headline">{`Log · ${selectedJobLog.id}`}</Text>
            <Button label="Close" variant="secondary" onPress={() => setSelectedJobLog(null)} />
          </View>
          <Text variant="mono">{selectedJobLog.text}</Text>
        </Card>
      ) : null}

      <View style={{ gap: spacing.sm }}>
        <Text variant="headline">{`History (${state?.history.length ?? 0})`}</Text>
        {(state?.history ?? []).slice(0, 10).map((job) => {
          const outcome = formatOutcome(job);
          return (
            <Card key={job.id}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <Text variant="headline">{job.title}</Text>
                <Chip label={outcome.label} tone={outcome.tone} />
              </View>
              <Button
                label="Log"
                variant="secondary"
                onPress={() => {
                  openLog(job.id).catch(() => undefined);
                }}
              />
            </Card>
          );
        })}
      </View>
    </ScrollView>
  );
}
