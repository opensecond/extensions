import { type TasksMobileUiKit } from "../host.js";
/** Props for [`IssueQuickChips`]. */
export interface IssueQuickChipsProps {
    readonly ui?: TasksMobileUiKit;
    readonly chips: readonly string[];
    readonly onPick: (chip: string) => void;
}
/** Horizontal quick-ask chip strip rendered above the composer inside `# issues`. */
export declare function IssueQuickChips({ ui: uiProp, chips, onPick }: IssueQuickChipsProps): import("react").JSX.Element | null;
export default IssueQuickChips;
