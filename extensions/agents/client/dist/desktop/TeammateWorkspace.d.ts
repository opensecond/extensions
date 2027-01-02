import type { Agent, Approver, Policy, TrustedRequester } from "@opensecond/api-types";
import { type AgentsDesktopHost, type AgentsDesktopUiKit } from "./types.js";
export interface TeammateWorkspaceProps {
    initialAgentId?: string;
    initialSpaceId?: number | null;
    layout?: "split" | "embedded";
    showSpacePills?: boolean;
    adding?: boolean;
    onAddingChange?: (adding: boolean) => void;
    onSummaryChange?: (summary: string) => void;
    /** Compact single-pane navigation inside a dialog (`TeamDrawer`). */
    compact?: boolean;
    /** Optional callback after opening chat or asking the Chief of Staff (closes drawer). */
    onCloseContainer?: () => void;
    /** Optional preview fallback data when running in preview mode. */
    previewAgents?: readonly Agent[];
    previewPoliciesByAgent?: Readonly<Record<string, readonly Policy[]>>;
    previewApprovers?: readonly Approver[];
    previewRequesters?: readonly TrustedRequester[];
    host?: AgentsDesktopHost;
    ui?: Partial<AgentsDesktopUiKit>;
}
/** Shared Space-native teammates master/detail workspace powering TeammatesPage, TeamDrawer, and SettingsAgentsPane. */
export declare function TeammateWorkspace({ initialAgentId, initialSpaceId, layout, showSpacePills, adding: controlledAdding, onAddingChange, onSummaryChange, compact, onCloseContainer, previewAgents, previewPoliciesByAgent, previewApprovers, previewRequesters, host: hostOverride, ui: uiOverride, }: TeammateWorkspaceProps): import("react").JSX.Element;
