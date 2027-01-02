import type { AgentRow } from "@opensecond/api-types";
/** Whether an agent stays calmly visible on Home (`needs_you` or `home_direct`). */
export declare function isCalmHomeAgent(agent: AgentRow): boolean;
/** True when an agent's rolled-up budget hit the 100% hard brake. */
export declare function isBudgetBrake(agent: Pick<AgentRow, "budget">): boolean;
/** True when an agent's rolled-up budget reached the 80%–99% soft warning. */
export declare function isBudgetWarn(agent: Pick<AgentRow, "budget">): boolean;
/** Formats integer USD cents cleanly (`$12.50`, `$0.00`). */
export declare function formatUsdCents(cents: number): string;
/** Formats a calm rollup budget gauge for an agent row or drawer card. */
export declare function formatBudgetGauge(agent: Pick<AgentRow, "budget" | "budgetLimitCents" | "budgetSpentCents">): {
    label: string;
    pct: number;
    tone: "ok" | "warn" | "brake";
} | null;
/** Count of agents tucked away inside team drawers. */
export declare function tuckedAgentsCount(agents: readonly AgentRow[] | null | undefined): number;
/** Count of agents with an active 80% warning or 100% hard brake. */
export declare function budgetAlertCounts(agents: readonly AgentRow[] | null | undefined): {
    warnings: number;
    brakes: number;
};
export interface OrgTreeNode {
    agent: AgentRow;
    depth: number;
    children: OrgTreeNode[];
    /** Agents that can be assigned as this agent's manager without creating a cycle. */
    managerCandidates: AgentRow[];
}
/** Builds a deterministic, cycle-safe manager -> direct-report hierarchy from `agents`. */
export declare function buildOrgTree(agents: readonly AgentRow[]): OrgTreeNode[];
/** Calm single-line summary cue for a lead agent on Home (descendant count or active workers). */
export declare function leadRollupCue(agent: AgentRow, allAgents: readonly AgentRow[]): string | null;
