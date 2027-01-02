import type { MentionCandidate } from "./mentions.js";
import { type AgentsMobileUiKit } from "./types.js";
export interface MentionListProps {
    readonly items: readonly MentionCandidate[];
    readonly onPick: (candidate: MentionCandidate) => void;
    readonly onInviteOutside?: () => void;
    readonly onNewBot?: () => void;
    readonly ui?: AgentsMobileUiKit;
}
/**
 * The `@` typeahead above the message box: grouped into `In this group` and `Add to group`
 * (1-tap add), scrollable across 60+ bots with crisp 44px rows and a pinned `+ New bot` footer.
 */
export declare function MentionList({ items, onPick, onInviteOutside, onNewBot, ui: uiOverride }: MentionListProps): import("react").JSX.Element | null;
