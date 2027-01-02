import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useCallback, useEffect, useMemo, useState } from "react";
import { createJobqClient } from "../api.js";
import { formatCoresHeld, formatOutcome, formatSummaryLine, formatWaitingPlan } from "../format.js";
/** Platform-neutral Mobile Job Queue screen rendered through injected native UI primitives. */
export function JobqBoardScreen({ http, ui }) {
    const { ScrollView, View, Text, Card, Chip, Button, theme } = ui;
    const { spacing } = theme;
    const client = useMemo(() => createJobqClient(http), [http]);
    const [state, setState] = useState(null);
    const [error, setError] = useState(null);
    const [selectedJobLog, setSelectedJobLog] = useState(null);
    const [expandedJobId, setExpandedJobId] = useState(null);
    const refresh = useCallback(async () => {
        try {
            const next = await client.getState(true);
            setState(next);
            setError(null);
        }
        catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        }
    }, [client]);
    useEffect(() => {
        refresh().catch(() => undefined);
    }, [refresh]);
    const toggleMachine = useCallback(async (machine) => {
        await client.patchMachine(machine.machine, { enabled: !machine.enabled });
        await refresh();
    }, [client, refresh]);
    const toggleLane = useCallback(async (lane, paused) => {
        await client.patchLane(lane, !paused);
        await refresh();
    }, [client, refresh]);
    const openLog = useCallback(async (jobId) => {
        const res = await client.getLog(jobId);
        setSelectedJobLog({ id: jobId, text: res.log || "(no output yet)" });
    }, [client]);
    const cancelJob = useCallback(async (jobId) => {
        await client.cancelJob(jobId);
        await refresh();
    }, [client, refresh]);
    return (_jsxs(ScrollView, { contentContainerStyle: { padding: spacing.md, gap: spacing.md }, children: [_jsxs(View, { style: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" }, children: [_jsxs(View, { style: { flex: 1 }, children: [_jsx(Text, { variant: "title", children: "Job Queue" }), _jsx(Text, { variant: "caption", tone: "secondary", children: state ? formatSummaryLine(state.summary) : "Loading…" })] }), _jsx(Button, { label: "Refresh", variant: "secondary", onPress: () => {
                            refresh().catch(() => undefined);
                        } })] }), error ? _jsx(Text, { tone: "error", children: error }) : null, _jsxs(View, { style: { gap: spacing.sm }, children: [_jsx(Text, { variant: "headline", children: "Machines" }), (state?.machines ?? []).map((m) => {
                        const cores = formatCoresHeld(m);
                        return (_jsxs(Card, { testID: `jobq-mobile-machine-${m.machine}`, children: [_jsxs(View, { style: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" }, children: [_jsxs(View, { style: { flex: 1 }, children: [_jsx(Text, { variant: "headline", children: m.place || m.machine }), _jsx(Text, { variant: "caption", tone: cores.over ? "warn" : "secondary", children: `${m.online ? "online" : "offline"} · ${cores.label}` })] }), _jsx(Button, { label: m.enabled ? "On" : "Off", variant: m.enabled ? "primary" : "secondary", onPress: () => {
                                                toggleMachine(m).catch(() => undefined);
                                            } })] }), _jsx(View, { style: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }, children: m.capabilities
                                        .filter((c) => !c.startsWith("os:") && !c.startsWith("arch:"))
                                        .map((cap) => (_jsx(Chip, { label: cap, tone: "muted" }, cap))) })] }, m.machine));
                    })] }), (state?.lanes.length ?? 0) > 0 ? (_jsxs(View, { style: { gap: spacing.xs }, children: [_jsx(Text, { variant: "headline", children: "Lanes" }), _jsx(View, { style: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }, children: (state?.lanes ?? []).map((l) => (_jsx(Chip, { label: `${l.lane} (${l.running}/${l.waiting}) · ${l.paused ? "Paused" : "Active"}`, tone: l.paused ? "warn" : "default", onPress: () => {
                                toggleLane(l.lane, l.paused).catch(() => undefined);
                            } }, l.lane))) })] })) : null, _jsxs(View, { style: { gap: spacing.sm }, children: [_jsx(Text, { variant: "headline", children: `Running (${state?.running.length ?? 0})` }), (state?.running ?? []).map((job) => (_jsxs(Card, { children: [_jsx(Text, { variant: "headline", children: job.title }), _jsx(Text, { variant: "caption", tone: "secondary", children: `${job.machine ?? "–"} · ${job.lane} · ${job.coresReserved}c` }), _jsxs(View, { style: { flexDirection: "row", gap: spacing.sm }, children: [_jsx(Button, { label: "Log", variant: "secondary", onPress: () => {
                                            openLog(job.id).catch(() => undefined);
                                        } }), _jsx(Button, { label: "Cancel", variant: "danger", onPress: () => {
                                            cancelJob(job.id).catch(() => undefined);
                                        } })] })] }, job.id)))] }), _jsxs(View, { style: { gap: spacing.sm }, children: [_jsx(Text, { variant: "headline", children: `Waiting (${state?.waiting.length ?? 0})` }), (state?.waiting ?? []).map((job) => (_jsxs(Card, { children: [_jsx(Text, { variant: "headline", children: job.title }), _jsx(Text, { variant: "caption", tone: "secondary", children: `${formatWaitingPlan(job)} · ${job.whyNotNow ?? "starting"}` }), _jsxs(View, { style: { flexDirection: "row", gap: spacing.sm }, children: [job.whyNotElsewhere.length > 0 ? (_jsx(Button, { label: expandedJobId === job.id ? "Hide why" : "Why?", variant: "secondary", onPress: () => setExpandedJobId((cur) => (cur === job.id ? null : job.id)) })) : null, _jsx(Button, { label: "Cancel", variant: "danger", onPress: () => {
                                            cancelJob(job.id).catch(() => undefined);
                                        } })] }), expandedJobId === job.id ? (_jsx(View, { style: { gap: spacing.xs }, children: job.whyNotElsewhere.map((b, idx) => (_jsx(Text, { variant: "caption", tone: "secondary", children: `${b.machine}: ${b.reason}` }, `${b.machine}-${idx}`))) })) : null] }, job.id)))] }), selectedJobLog ? (_jsxs(Card, { testID: "jobq-mobile-log", children: [_jsxs(View, { style: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" }, children: [_jsx(Text, { variant: "headline", children: `Log · ${selectedJobLog.id}` }), _jsx(Button, { label: "Close", variant: "secondary", onPress: () => setSelectedJobLog(null) })] }), _jsx(Text, { variant: "mono", children: selectedJobLog.text })] })) : null, _jsxs(View, { style: { gap: spacing.sm }, children: [_jsx(Text, { variant: "headline", children: `History (${state?.history.length ?? 0})` }), (state?.history ?? []).slice(0, 10).map((job) => {
                        const outcome = formatOutcome(job);
                        return (_jsxs(Card, { children: [_jsxs(View, { style: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" }, children: [_jsx(Text, { variant: "headline", children: job.title }), _jsx(Chip, { label: outcome.label, tone: outcome.tone })] }), _jsx(Button, { label: "Log", variant: "secondary", onPress: () => {
                                        openLog(job.id).catch(() => undefined);
                                    } })] }, job.id));
                    })] })] }));
}
