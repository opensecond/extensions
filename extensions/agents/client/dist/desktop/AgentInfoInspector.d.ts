import { type AgentsDesktopHost, type AgentsDesktopUiKit } from "./types.js";
export interface AgentInfoInspectorProps {
    roomId: number;
    agentId: string;
    canReturnToGroup?: boolean;
    onBackToGroup?: () => void;
    onClose?: () => void;
    host?: AgentsDesktopHost;
    ui?: Partial<AgentsDesktopUiKit>;
}
/** W13.8L/D Desktop Agent Info Inspector. */
export declare function AgentInfoInspector({ roomId, agentId, canReturnToGroup, onBackToGroup, onClose, host: hostOverride, ui: uiOverride, }: AgentInfoInspectorProps): import("react").JSX.Element;
