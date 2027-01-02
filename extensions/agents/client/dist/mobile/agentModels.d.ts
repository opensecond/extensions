import type { AgentBrainView, AgentBrainWrite, ComputeTargetDto, PickerInstance, PickerModel } from "@opensecond/api-types";
/** Which of an agent's two model roles is being displayed or edited. */
export type AgentModelRole = "primary" | "work";
/** Canonical brand logo identifier for compute drivers shown in model pickers. */
export type AgentBrandId = "antigravity" | "claude" | "openai" | "openrouter";
export declare const ROLE_COPY: Readonly<Record<AgentModelRole, {
    title: string;
    subtitle: string;
    pickerSubtitle: string;
}>>;
export declare const THINKING_OPTION_ID = "effort";
export interface ThinkingChoice {
    value: string;
    label: string;
}
export interface EngineGroupModel {
    model: PickerModel;
    instance: PickerInstance;
    thinkingChoices: ThinkingChoice[];
    defaultThinking: string | null;
}
export interface EngineGroup {
    key: string;
    driver: string;
    label: string;
    brand: AgentBrandId | null;
    devices: string[];
    deviceSummary: string;
    models: EngineGroupModel[];
}
export interface RoleSummary {
    summary: string;
    modelName: string;
    thinkingLabel: string | null;
    baseModelId: string | null;
    thinkingLevel: string | null;
    brand: AgentBrandId | null;
    engineLabel: string | null;
    isDefaultPolicy: boolean;
}
/** Brand logo id for a compute driver. */
export declare function brandForDriver(driver?: string | null): AgentBrandId | null;
/** Display name for a compute driver group heading. */
export declare function engineNameForDriver(driver?: string | null): string;
/** Splits an ACP model id into its base model id and thinking level suffix when present. */
export declare function splitModelLevel(modelId: string): {
    baseId: string;
    level: string | null;
};
/** Human-readable name from a model id when no picker descriptor is loaded. */
export declare function formatModelName(modelId: string): string;
/** Human-readable label for a thinking/effort level value. */
export declare function thinkingLabelFor(value?: string | null): string | null;
/** Extracts selectable thinking/effort choices from a picker model descriptor. */
export declare function thinkingChoicesForModel(model: PickerModel): {
    choices: ThinkingChoice[];
    defaultLevel: string | null;
};
/** Groups connected picker instances by engine/driver for the role model picker sub-sheet. */
export declare function groupPickerEngines(instances: readonly PickerInstance[]): EngineGroup[];
/** Resolves display metadata for one role (`primary` or `work`) on an agent brain view. */
export declare function parseRoleSelection(target: ComputeTargetDto | null | undefined, options: Record<string, string> | null | undefined, instances: readonly PickerInstance[]): RoleSummary;
/** Builds a full `AgentBrainWrite` updating one role while preserving the other role and toggles. */
export declare function buildRoleBrainWrite(current: AgentBrainView, role: AgentModelRole, picked: {
    instance: PickerInstance;
    modelId: string;
    thinkingLevel?: string | null;
}): AgentBrainWrite;
