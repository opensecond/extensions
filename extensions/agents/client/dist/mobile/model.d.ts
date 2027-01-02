import type { ActionKind, AgentRow, ChannelKind, Policy, TrustedRequester } from "@opensecond/api-types";
/** Fixed-core action kinds that always remain strictly owner-only. */
export declare const FIXED_CORE_KINDS: readonly ["payment", "credential", "secret", "account_security", "as_owner"];
/** Configurable non-fixed-core action kinds. */
export declare const CONFIGURABLE_KINDS: readonly ["post", "send", "merge", "deploy", "create", "other"];
export type PolicyTarget = {
    mode: "owner";
} | {
    mode: "none";
} | {
    mode: "external";
    approvers: string[];
};
/** Human-readable name for an action kind chip or policy row. */
export declare function kindName(kind: ActionKind): string;
export declare function isFixedCoreKind(kind: string): boolean;
/** Resolves the effective policy target for `kind`, defaulting to `"owner"`. */
export declare function policyTarget(policies: readonly Policy[], kind: string): PolicyTarget;
/** Sets `kind` to `"owner"` or `"none"` while preserving other configurable kinds and locking fixed-core kinds. */
export declare function setPolicyMode(policies: readonly Policy[], kind: string, mode: "owner" | "none"): Policy[];
/** Toggles an external `approverId` on `kind` between owner, single approver, and multi-approver policies. */
export declare function togglePolicyApprover(policies: readonly Policy[], kind: string, approverId: string): Policy[];
/** Trusted requesters bound to `agentId`. */
export declare function requestersForAgent(all: readonly TrustedRequester[], agentId: string): TrustedRequester[];
/** Adds or replaces one verified trusted requester for `agentId` without altering other agents' rows. */
export declare function upsertAgentRequester(all: readonly TrustedRequester[], input: {
    agent: string;
    requester: string;
    channelKind: ChannelKind;
    workspace?: string;
    user: string;
}): TrustedRequester[];
/** Removes one trusted requester entry from `all` without mutating other rows. */
export declare function removeAgentRequester(all: readonly TrustedRequester[], target: TrustedRequester): TrustedRequester[];
/** Reporting hierarchy node for teammate management sheets. */
export interface OrgTreeNode {
    readonly agent: AgentRow;
    readonly depth: number;
    readonly children: OrgTreeNode[];
    readonly managerCandidates: AgentRow[];
}
/** Builds a cycle-safe reporting hierarchy tree for `agents`, computing valid manager candidates for each node. */
export declare function buildOrgTree(agents: readonly AgentRow[]): OrgTreeNode[];
