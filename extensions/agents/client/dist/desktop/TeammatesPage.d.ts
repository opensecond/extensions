import { type TeammateWorkspaceProps } from "./TeammateWorkspace.js";
import { type AgentsDesktopHost, type AgentsDesktopUiKit } from "./types.js";
export interface TeammatesPageProps {
    host?: AgentsDesktopHost;
    ui?: Partial<AgentsDesktopUiKit>;
    workspaceProps?: Omit<TeammateWorkspaceProps, "layout" | "adding" | "onAddingChange" | "onSummaryChange" | "host" | "ui">;
}
/** W11.4 Space-native Teammates warm atmospheric 2-pane split view. */
export declare function TeammatesPage({ host: hostOverride, ui: uiOverride, workspaceProps }: TeammatesPageProps): import("react").JSX.Element;
