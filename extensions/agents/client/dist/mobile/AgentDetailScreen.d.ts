import type { Agent, AgentPage, Policy } from "@opensecond/api-types";
import { type ChiefOfStaff } from "./spaceTeammates.js";
import { type AgentsMobileHost, type AgentsMobileUiKit } from "./types.js";
export interface TeammateProfileContentProps {
    readonly agent: Agent;
    readonly spaceName: string;
    readonly isPersonalSpace?: boolean;
    readonly chief: ChiefOfStaff;
    readonly policies: readonly Policy[];
    readonly busy?: boolean;
    readonly onToggleEnabled: (enabled: boolean) => void;
    readonly onMessage: () => void;
    readonly onAskChiefAdjust: (prompt: string) => void;
    readonly onOpenApprovals: () => void;
    readonly onOpenLimit: () => void;
    readonly onOpenAdvanced: () => void;
    readonly ui?: AgentsMobileUiKit;
}
/**
 * Pure calm, minimal Teammate profile sheet: centered rounded-square hero avatar, Space pill,
 * Active switch pill, side-by-side `Message` + `Ask [Chief] to adjust` buttons, whisper caption,
 * 2-row icon summary card, and one quiet `Manual & advanced settings` row.
 */
export declare function TeammateProfileContent({ agent, spaceName, isPersonalSpace, chief, policies, busy, onToggleEnabled, onMessage, onAskChiefAdjust, onOpenApprovals, onOpenLimit, onOpenAdvanced, ui: uiOverride, }: TeammateProfileContentProps): import("react").JSX.Element;
export interface AgentDetailScreenProps {
    readonly id: string;
    readonly name?: string;
    readonly initialPage?: AgentPage | null;
    readonly host?: AgentsMobileHost;
}
/** Connected Teammate profile screen backed by `AgentsMobileHost`. */
export declare function AgentDetailScreen({ id, initialPage, host: hostOverride }: AgentDetailScreenProps): import("react").JSX.Element | null;
