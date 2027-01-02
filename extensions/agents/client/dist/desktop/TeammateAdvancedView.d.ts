import type { Agent, AgentEscalationPolicy, AgentPrincipalKind, AgentRow, AgentSupervisionAction, AgentVisibilityMode, Approver, Policy, SpaceView, TrustedRequester } from "@opensecond/api-types";
import { type AgentsDesktopHost, type AgentsDesktopUiKit } from "./types.js";
export interface TeammateProfileOps {
    toggle: (enabled: boolean) => void;
    msg: () => void;
    adjust: (prompt: string) => void;
    history: () => void;
    limit: (limitCents: number | null) => void;
    policy: (kind: string, approver: string) => void;
    persona: (persona: string | null) => void;
    kind: (kind: AgentPrincipalKind) => void;
    sup: (change: {
        reportsTo?: string | null;
        visibilityMode?: AgentVisibilityMode;
        escalationPolicy?: AgentEscalationPolicy;
    }) => void;
    supAct: (action: AgentSupervisionAction) => void;
    addApp: (name: string, webhookUrl: string) => void;
    rmApp: (id: string) => void;
    addReq: (label: string) => void;
    rmReq: (index: number) => void;
    brain: (brain: NonNullable<Agent["brain"]>) => void;
    del: () => void;
}
/** Shared configurable action approval rows used by both Approvals subview and Advanced settings. */
export declare function PolicySelectRows({ policies, approvers, onSave, ui: uiOverride, }: {
    policies: readonly Policy[];
    approvers: readonly Approver[];
    onSave: (kind: string, approver: string) => void;
    ui?: Partial<AgentsDesktopUiKit>;
}): import("react").JSX.Element;
export interface TeammateAdvancedViewProps {
    agent: Agent;
    allAgents: readonly AgentRow[];
    policies: readonly Policy[];
    approvers: readonly Approver[];
    requesters: readonly TrustedRequester[];
    spaces: readonly SpaceView[];
    busy?: boolean;
    ops: TeammateProfileOps;
    onBack: () => void;
    host?: AgentsDesktopHost;
    ui?: Partial<AgentsDesktopUiKit>;
}
/** Power-user surface keeping manual settings off the calm primary teammate profile. */
export declare function TeammateAdvancedView(p: TeammateAdvancedViewProps): import("react").JSX.Element;
export default TeammateAdvancedView;
