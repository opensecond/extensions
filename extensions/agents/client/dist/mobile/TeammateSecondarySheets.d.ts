import type { Agent, AgentEscalationPolicy, AgentRow, AgentSupervisionAction, AgentVisibilityMode, Approver, ApproverChange, Policy, SpaceView, TrustedRequester } from "@opensecond/api-types";
import { type AgentsMobileHost, type AgentsMobileUiKit } from "./types.js";
export interface ApprovalsSheetProps {
    readonly visible: boolean;
    readonly agent: Agent;
    readonly policies: readonly Policy[];
    readonly approvers: readonly Approver[];
    readonly busy?: boolean;
    readonly error?: string | null;
    readonly onSavePolicies: (next: Policy[]) => void;
    readonly onOpenPendingApprovals: () => void;
    readonly onClose: () => void;
    readonly ui?: AgentsMobileUiKit;
}
/** Secondary sheet for inspecting and adjusting one teammate's approval rules. */
export declare function ApprovalsSheet({ visible, agent, policies, approvers, busy, error, onSavePolicies, onOpenPendingApprovals, onClose, ui: uiOverride, }: ApprovalsSheetProps): import("react").JSX.Element;
export interface MonthlyLimitSheetProps {
    readonly visible: boolean;
    readonly agent: Agent;
    readonly busy?: boolean;
    readonly error?: string | null;
    readonly onSaveLimit: (limitCents: number | null) => void;
    readonly onClose: () => void;
    readonly ui?: AgentsMobileUiKit;
}
/** Secondary sheet for setting a calm monthly spend limit with quick-pick presets. */
export declare function MonthlyLimitSheet({ visible, agent, busy, error, onSaveLimit, onClose, ui: uiOverride }: MonthlyLimitSheetProps): import("react").JSX.Element;
export interface AdvancedTeammateSheetProps {
    readonly visible: boolean;
    readonly agent: Agent;
    readonly allAgents: readonly AgentRow[];
    readonly policies: readonly Policy[];
    readonly approvers: readonly Approver[];
    readonly allRequesters: readonly TrustedRequester[];
    readonly spaces: readonly SpaceView[];
    readonly busy?: boolean;
    readonly error?: string | null;
    readonly onSavePersona: (persona: string | null) => void;
    readonly onSavePolicies: (next: Policy[]) => void;
    readonly onSaveSupervision: (change: {
        reportsTo?: string | null;
        visibilityMode?: AgentVisibilityMode;
        escalationPolicy?: AgentEscalationPolicy;
    }) => void;
    readonly onSupervisionAction: (action: AgentSupervisionAction) => void;
    readonly onSaveRequesters: (next: TrustedRequester[]) => void;
    readonly onCreateApprover: (approver: Approver) => void;
    readonly onUpdateApprover: (id: string, change: ApproverChange) => void;
    readonly onDeleteApprover: (id: string) => void;
    readonly onDeleteAgent: () => void;
    readonly onClose: () => void;
    readonly host?: AgentsMobileHost;
    readonly ui?: AgentsMobileUiKit;
}
/**
 * Secondary "Manual & advanced settings" sheet preserving power-user controls
 * (instructions editor, model roles, Space & reporting, external approvers, trusted senders, and Delete teammate).
 */
export declare function AdvancedTeammateSheet({ visible, agent, allAgents, policies, approvers, allRequesters, spaces, busy, error, onSavePersona, onSavePolicies, onSaveSupervision, onSupervisionAction, onSaveRequesters, onCreateApprover, onUpdateApprover, onDeleteApprover, onDeleteAgent, onClose, host: hostOverride, ui: uiOverride, }: AdvancedTeammateSheetProps): import("react").JSX.Element;
