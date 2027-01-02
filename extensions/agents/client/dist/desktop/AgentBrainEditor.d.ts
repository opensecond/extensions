import type { Agent, AgentBrainView, AgentBrainWrite, ComputePolicyView, ProviderInstance, SpaceComputeView } from "@opensecond/api-types";
import { type AgentsDesktopHost, type AgentsDesktopUiKit } from "./types.js";
export interface AgentBrainEditorProps {
    agent: Agent;
    spaceName: string;
    policies?: readonly ComputePolicyView[];
    spaceCompute?: SpaceComputeView | null;
    instances?: readonly ProviderInstance[];
    initialBrain?: AgentBrainView | null;
    onSaveBrain?: (body: AgentBrainWrite) => Promise<AgentBrainView>;
    onSaved?: (brain: AgentBrainView) => void;
    host?: AgentsDesktopHost;
    ui?: Partial<AgentsDesktopUiKit>;
}
/** Persistent Brain compute editor bound to `/api/agents/{id}/brain`. */
export declare function AgentBrainEditor({ agent, spaceName, policies: policiesProp, spaceCompute: spaceComputeProp, instances: instancesProp, initialBrain, onSaveBrain, onSaved, host: hostOverride, ui: uiOverride, }: AgentBrainEditorProps): import("react").JSX.Element;
export default AgentBrainEditor;
