import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from "react";
import { apiErrorCode, useAgentsDesktopHost, useAgentsDesktopUiKit } from "./types.js";
const MODE_OPTIONS = [
    { value: "", label: "Default" },
    { value: "supervised", label: "Supervised" },
    { value: "auto-edits", label: "Auto-edits" },
    { value: "auto", label: "Auto" },
    { value: "full", label: "Full access" },
];
const EFFORT_OPTIONS = [
    { value: "", label: "Default" },
    { value: "low", label: "Low" },
    { value: "medium", label: "Medium" },
    { value: "high", label: "High" },
    { value: "xhigh", label: "Extra" },
];
const COST_OPTIONS = [
    { value: "included_quota", label: "Included quota" },
    { value: "metered_api", label: "Metered API" },
    { value: "local_free", label: "Local / free" },
];
function instanceKey(instance) {
    return `${instance.device}/${instance.id}`;
}
/** Persistent Brain compute editor bound to `/api/agents/{id}/brain`. */
export function AgentBrainEditor({ agent, spaceName, policies: policiesProp, spaceCompute: spaceComputeProp, instances: instancesProp, initialBrain, onSaveBrain, onSaved, host: hostOverride, ui: uiOverride, }) {
    const host = useAgentsDesktopHost(hostOverride);
    const { Badge, Button, Icon, Input, Select } = useAgentsDesktopUiKit(uiOverride);
    const spaceId = agent.homeSpace ?? 1;
    const [loadedBrain, setLoadedBrain] = useState(initialBrain ?? host.agentBrainsById?.[agent.id] ?? agent.brain ?? null);
    const policies = policiesProp ?? host.computePolicies ?? [];
    const spaceCompute = spaceComputeProp ?? host.spaceComputeBySpace?.[spaceId] ?? null;
    const instances = instancesProp ?? host.providerInstances ?? [];
    useEffect(() => {
        setLoadedBrain(initialBrain ?? host.agentBrainsById?.[agent.id] ?? agent.brain ?? null);
        if (host.preview || !host.api?.getBrainOrNull)
            return undefined;
        const ctrl = new AbortController();
        host.api
            .getBrainOrNull(agent.id, ctrl.signal)
            .then((brain) => {
            if (!ctrl.signal.aborted && brain)
                setLoadedBrain(brain);
        })
            .catch(() => undefined);
        return () => ctrl.abort();
    }, [agent.brain, agent.id, host.agentBrainsById, host.api, host.preview, initialBrain]);
    const savedBrain = loadedBrain ?? agent.brain ?? null;
    const [primaryKey, setPrimaryKey] = useState("");
    const [model, setModel] = useState("");
    const [costClass, setCostClass] = useState("included_quota");
    const [workKey, setWorkKey] = useState("");
    const [workModel, setWorkModel] = useState("");
    const [workEffort, setWorkEffort] = useState("");
    const [lowEffortEvents, setLowEffortEvents] = useState(false);
    const [strictProvider, setStrictProvider] = useState(false);
    const [policyId, setPolicyId] = useState("");
    const [mode, setMode] = useState("");
    const [effort, setEffort] = useState("");
    const [thinking, setThinking] = useState("");
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState(null);
    useEffect(() => {
        setError(null);
        if (savedBrain?.primary) {
            setPrimaryKey(`${savedBrain.primary.device}/${savedBrain.primary.instanceId}`);
            setModel(savedBrain.primary.model);
            setCostClass(savedBrain.primary.costClass ?? "included_quota");
        }
        else {
            setPrimaryKey("");
            setModel("");
            setCostClass("included_quota");
        }
        if (savedBrain?.work) {
            setWorkKey(`${savedBrain.work.device}/${savedBrain.work.instanceId}`);
            setWorkModel(savedBrain.work.model);
        }
        else {
            setWorkKey("");
            setWorkModel("");
        }
        setWorkEffort(savedBrain?.workOptions?.effort ?? "");
        setLowEffortEvents(Boolean(savedBrain?.lowEffortEvents));
        setStrictProvider(Boolean(savedBrain?.strictProvider));
        setPolicyId(savedBrain?.policyId ?? "");
        setMode(savedBrain?.mode ?? "");
        setEffort(savedBrain?.options?.effort ?? "");
        setThinking(savedBrain?.options?.thinking ?? "");
    }, [agent.id, savedBrain]);
    const selectedInstance = instances.find((i) => instanceKey(i) === primaryKey) ?? null;
    const selectedWorkInstance = instances.find((i) => instanceKey(i) === workKey) ?? null;
    const ungranted = Boolean((primaryKey &&
        spaceCompute?.explicitGrants &&
        !(spaceCompute.grants ?? []).some((g) => `${g.device}/${g.instanceId}` === primaryKey)) ||
        (workKey && spaceCompute?.explicitGrants && !(spaceCompute.grants ?? []).some((g) => `${g.device}/${g.instanceId}` === workKey)));
    const handleSave = async () => {
        setSaving(true);
        setError(null);
        try {
            const options = {};
            if (effort)
                options.effort = effort;
            if (thinking.trim())
                options.thinking = thinking.trim();
            const [fallbackDevice, fallbackInstance] = primaryKey ? primaryKey.split("/") : ["", ""];
            const toDriverKind = (raw) => raw === "claude" || raw === "acp" || raw === "codex" || raw === "opencode" || raw === "http" ? raw : "claude";
            const primary = primaryKey && model.trim()
                ? {
                    device: selectedInstance?.device ?? fallbackDevice ?? "server",
                    instanceId: selectedInstance?.id ?? fallbackInstance ?? primaryKey,
                    driver: toDriverKind(selectedInstance?.driver ?? savedBrain?.primary?.driver),
                    continuationFamily: selectedInstance?.continuationFamily ?? savedBrain?.primary?.continuationFamily ?? "claude",
                    model: model.trim(),
                    costClass,
                    supportsNativeSwarm: savedBrain?.primary?.supportsNativeSwarm ?? selectedInstance?.driver === "claude",
                    supportsGuardedGate: true,
                }
                : null;
            const workOptions = {};
            if (workEffort)
                workOptions.effort = workEffort;
            const [fallbackWorkDevice, fallbackWorkInstance] = workKey ? workKey.split("/") : ["", ""];
            const workDriver = toDriverKind(selectedWorkInstance?.driver ?? savedBrain?.work?.driver);
            const work = workKey && workModel.trim()
                ? {
                    device: selectedWorkInstance?.device ?? fallbackWorkDevice ?? "server",
                    instanceId: selectedWorkInstance?.id ?? fallbackWorkInstance ?? workKey,
                    driver: workDriver,
                    continuationFamily: selectedWorkInstance?.continuationFamily ?? savedBrain?.work?.continuationFamily ?? "claude",
                    model: workModel.trim(),
                    options: workOptions,
                    costClass,
                    supportsNativeSwarm: savedBrain?.work?.supportsNativeSwarm ?? selectedWorkInstance?.driver === "claude",
                    supportsGuardedGate: true,
                }
                : null;
            const payload = {
                primary,
                policyId: policyId || null,
                options,
                work,
                workOptions,
                lowEffortEvents,
                strictProvider,
                mode: mode ? mode : null,
            };
            const saved = onSaveBrain
                ? await onSaveBrain(payload)
                : !host.preview && host.api?.setBrain
                    ? await host.api.setBrain(agent.id, payload)
                    : {
                        agentId: agent.id,
                        primary,
                        policyId: policyId || null,
                        options,
                        work,
                        workOptions,
                        lowEffortEvents,
                        strictProvider,
                        mode: mode ? mode : null,
                        updatedAt: new Date().toISOString(),
                    };
            setLoadedBrain(saved);
            host.toast?.({ title: `Saved Brain for ${agent.name}`, tone: "success" });
            onSaved?.(saved);
        }
        catch (err) {
            const code = apiErrorCode(err);
            const message = code === "space_compute_denied"
                ? `This compute target is not granted to ${spaceName}. Grant it in Settings -> Providers -> Space Grants first.`
                : err instanceof Error
                    ? err.message
                    : "Could not save Agent Brain";
            setError(message);
            host.toast?.({ title: "Could not save Brain", description: message, tone: "danger" });
        }
        finally {
            setSaving(false);
        }
    };
    const instanceOptions = [
        { value: "", label: "None (use policy)" },
        ...instances.map((i) => ({ value: instanceKey(i), label: `${i.label} (${i.device})` })),
        ...(primaryKey && !selectedInstance ? [{ value: primaryKey, label: primaryKey }] : []),
    ];
    const workInstanceOptions = [
        { value: "", label: "Space worker policy (default)" },
        ...instances.map((i) => ({ value: instanceKey(i), label: `${i.label} (${i.device})` })),
        ...(workKey && !selectedWorkInstance ? [{ value: workKey, label: workKey }] : []),
    ];
    const policyOptions = [{ value: "", label: "Space default" }, ...policies.map((p) => ({ value: p.id, label: p.label }))];
    return (_jsxs("div", { "data-testid": "agent-brain-editor", className: "flex flex-col gap-3 border-t border-[var(--eh-border-subtle)] pt-3", children: [_jsxs("div", { className: "flex flex-wrap items-center justify-between gap-2", children: [_jsxs("div", { className: "flex items-center gap-1.5 text-caption font-semibold text-[var(--eh-text)]", children: [_jsx(Icon, { name: "cpu", className: "h-3.5 w-3.5 text-[var(--eh-text-muted)]" }), _jsx("span", { children: "Persistent Brain" })] }), savedBrain?.policyId && _jsxs(Badge, { tone: "neutral", children: ["Policy: ", savedBrain.policyId] })] }), _jsxs("div", { className: "flex flex-col gap-2", children: [_jsx("span", { className: "text-caption font-semibold text-[var(--eh-text-muted)]", children: "Chat & Orchestration" }), _jsxs("div", { className: "grid grid-cols-1 gap-2.5 sm:grid-cols-2", children: [_jsx(Select, { label: "Primary target", value: primaryKey, onChange: setPrimaryKey, options: instanceOptions }), _jsx("div", { "data-testid": "agent-brain-policy-select", children: _jsx(Select, { label: "Fallback policy", value: policyId, onChange: setPolicyId, options: policyOptions }) })] }), primaryKey && (_jsxs("div", { className: "grid grid-cols-1 gap-2.5 sm:grid-cols-2", children: [_jsx(Input, { "data-testid": "agent-brain-model-input", label: "Primary model", inputSize: "sm", monospace: true, value: model, onChange: (e) => setModel(e.target.value), placeholder: "e.g. gemini-helium" }), _jsx(Select, { label: "Cost class", value: costClass, onChange: (v) => setCostClass(v), options: COST_OPTIONS })] })), _jsxs("div", { className: "grid grid-cols-1 gap-2.5 sm:grid-cols-3", children: [_jsx(Select, { label: "Access mode", value: mode, onChange: (v) => setMode(v), options: MODE_OPTIONS }), _jsx(Select, { label: "Thinking / Effort", value: effort, onChange: setEffort, options: EFFORT_OPTIONS }), _jsx(Input, { label: "Thinking option", inputSize: "sm", value: thinking, onChange: (e) => setThinking(e.target.value), placeholder: "Optional" })] }), _jsxs("label", { className: "flex items-start gap-2 text-caption text-[var(--eh-text)]", children: [_jsx("input", { type: "checkbox", "data-testid": "agent-brain-low-effort-events", className: "mt-0.5", checked: lowEffortEvents, onChange: (e) => setLowEffortEvents(e.target.checked) }), _jsxs("span", { children: [_jsx("span", { className: "font-medium", children: "Fast background checks" }), _jsx("span", { className: "block text-[var(--eh-text-muted)]", children: "Use Low thinking on quiet watch & event checks" })] })] })] }), _jsxs("div", { className: "flex flex-col gap-2 border-t border-[var(--eh-border-subtle)] pt-3", children: [_jsx("span", { className: "text-caption font-semibold text-[var(--eh-text-muted)]", children: "Threads & Deep Work" }), _jsxs("div", { className: "grid grid-cols-1 gap-2.5 sm:grid-cols-2", children: [_jsx(Select, { label: "Work target", value: workKey, onChange: setWorkKey, options: workInstanceOptions }), workKey && _jsx(Select, { label: "Work thinking / effort", value: workEffort, onChange: setWorkEffort, options: EFFORT_OPTIONS })] }), workKey && (_jsx(Input, { "data-testid": "agent-brain-work-model-input", label: "Work model", inputSize: "sm", monospace: true, value: workModel, onChange: (e) => setWorkModel(e.target.value), placeholder: "e.g. gemini-neon" })), _jsxs("label", { className: "flex items-start gap-2 text-caption text-[var(--eh-text)]", children: [_jsx("input", { type: "checkbox", "data-testid": "agent-brain-strict-provider", className: "mt-0.5", checked: strictProvider, onChange: (e) => setStrictProvider(e.target.checked) }), _jsxs("span", { children: [_jsx("span", { className: "font-medium", children: "Stay on selected provider" }), _jsx("span", { className: "block text-[var(--eh-text-muted)]", children: "Never fall back to another AI provider" })] })] })] }), ungranted && (_jsxs("div", { className: "flex items-center gap-2 rounded-[var(--eh-radius-md)] border border-[var(--eh-border)] bg-[var(--eh-warn-soft)] px-2.5 py-1.5 text-caption text-[var(--eh-warn)]", children: [_jsx(Icon, { name: "alert-triangle", className: "h-3.5 w-3.5 shrink-0" }), _jsxs("span", { children: ["Not granted to ", spaceName, " \u2014 save will require a Space compute grant."] })] })), error && (_jsx("p", { "data-testid": "agent-brain-error", className: "text-caption text-[var(--eh-danger)]", children: error })), _jsx("div", { className: "flex items-center justify-end gap-2", children: _jsx(Button, { size: "sm", variant: "secondary", "data-testid": "agent-brain-save", loading: saving, disabled: Boolean((primaryKey && !model.trim()) || (workKey && !workModel.trim())), onClick: () => {
                        handleSave().catch(() => undefined);
                    }, children: "Save Brain" }) })] }));
}
export default AgentBrainEditor;
