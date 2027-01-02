import type { AgentGroupMembership, AgentInfoResponse, AgentInfoUpdateRequest, AgentMode, AvailableGroupSummary } from "@opensecond/api-types";
import { type AgentsMobileHost, type AgentsMobileUiKit } from "./types.js";
export interface AgentInfoContentProps {
    readonly info: AgentInfoResponse;
    readonly busy?: boolean;
    readonly onMessage: () => void;
    readonly onVoice: () => void;
    readonly onSearch: () => void;
    readonly onUpdate: (patch: AgentInfoUpdateRequest) => void;
    readonly onOpenApprovals: () => void;
    readonly onOpenModelCompute?: () => void;
    readonly onOpenGroup: (group: AgentGroupMembership) => void;
    readonly onChangeGroupMode: (group: AgentGroupMembership, mode: AgentMode) => void;
    readonly onAddToGroup: (group: AvailableGroupSummary) => void;
    readonly ui?: AgentsMobileUiKit;
}
/**
 * Pure presentation for Agent Info (Top View + Scrolled Controls & Groups in Common).
 * Full Morning Light & Evening Dark parity via injected `AgentsMobileUiKit`.
 */
export declare function AgentInfoContent({ info, busy, onMessage, onVoice, onSearch, onUpdate, onOpenApprovals, onOpenModelCompute, onOpenGroup, onChangeGroupMode, onAddToGroup, ui: uiOverride, }: AgentInfoContentProps): import("react").JSX.Element;
export interface AgentInfoScreenProps {
    readonly id: string;
    readonly name?: string;
    readonly room?: number;
    readonly initialInfo?: AgentInfoResponse | null;
    readonly host?: AgentsMobileHost;
}
/** Connected Agent Info screen backed by `AgentsMobileHost`. */
export declare function AgentInfoScreen({ id, room, initialInfo, host: hostOverride }: AgentInfoScreenProps): import("react").JSX.Element | null;
