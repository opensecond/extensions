import type { AgentPrincipalKind, ComputePolicyView, SpaceView } from "@opensecond/api-types";
import { type ChiefOfStaff } from "./spaceTeammates.js";
import { type AgentsDesktopUiKit } from "./types.js";
export interface NewTeammatePanelProps {
    chief: ChiefOfStaff;
    spaces: readonly SpaceView[];
    defaultSpaceId: number;
    policies: readonly ComputePolicyView[];
    busy?: boolean;
    error?: string | null;
    onAskChief: (prompt: string) => void;
    onCreateManual: (input: {
        name: string;
        homeSpace: number;
        principalKind: AgentPrincipalKind;
        policyId?: string;
        persona: string | null;
    }) => void;
    onImport: () => void;
    onClose?: () => void;
    ui?: Partial<AgentsDesktopUiKit>;
}
/** Conversation-first "+ New teammate" flow leading with asking the Chief of Staff, plus quiet manual/import links. */
export declare function NewTeammatePanel({ chief, spaces, defaultSpaceId, policies, busy, error, onAskChief, onCreateManual, onImport, onClose, ui: uiOverride, }: NewTeammatePanelProps): import("react").JSX.Element;
