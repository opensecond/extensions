import { type Pr5BoardStage, type Pr5GlyphKind } from "../../work-items.js";
import { type TasksMobileHostBridge, type TasksMobileUiKit } from "../host.js";
/** Maps a PR 5 work-item glyph kind to an icon name + semantic color. */
export declare function WorkItemGlyphBadge({ ui, state, size, }: {
    readonly ui: TasksMobileUiKit;
    readonly state: Pr5GlyphKind;
    readonly size?: number;
}): import("react").JSX.Element;
/** Props for the embeddable [`IssuesBoardView`] (used both standalone and inside `# issues` via `roomViewOverrides`). */
export interface IssuesBoardViewProps {
    readonly host?: TasksMobileHostBridge;
    readonly roomId?: number;
    readonly spaceId?: number | null;
    readonly topInset?: number;
    readonly bottomInset?: number;
    readonly initialStage?: Pr5BoardStage;
    readonly onOpenIssue?: (threadId: number, key: string, title: string) => void;
    readonly onOpenOlderIssues?: () => void;
}
/**
 * Mobile Issues Board view powered by `../work-items.js`:
 * - Top amber "N need(s) you" banner when items await owner decisions or acceptance
 * - 4-stage segmented bar (`To do`, `Working`, `In review`, `Done`, real live counts, no Backlog)
 * - Finish-line issue cards with lead/helpers & status glyphs
 * - Ends `Done` with "Find older or cancelled"
 */
export declare function IssuesBoardView({ host: hostOverride, roomId, spaceId, topInset, bottomInset, initialStage, onOpenIssue, onOpenOlderIssues, }: IssuesBoardViewProps): import("react").JSX.Element;
/** Props for standalone [`IssuesBoardScreen`]. */
export interface IssuesBoardScreenProps {
    readonly host?: TasksMobileHostBridge;
    readonly spaceId?: number | null;
    readonly roomId?: number;
    readonly initialStage?: Pr5BoardStage;
}
/** Standalone Mobile Issues Board screen wrapping [`IssuesBoardView`]. */
export declare function IssuesBoardScreen({ host: hostOverride, spaceId, roomId, initialStage }: IssuesBoardScreenProps): import("react").JSX.Element;
/** Props for [`OlderIssuesScreen`]. */
export interface OlderIssuesScreenProps {
    readonly host?: TasksMobileHostBridge;
    readonly spaceId?: number | null;
    readonly hostRoomId?: number;
}
/** Search screen for older Done (> 14 days), cancelled, and historical issues. */
export declare function OlderIssuesScreen({ host: hostOverride, spaceId, hostRoomId }: OlderIssuesScreenProps): import("react").JSX.Element;
export default IssuesBoardScreen;
