import type { SpaceView } from "@opensecond/api-types";
import { type ChiefOfStaff } from "./spaceTeammates.js";
import { type AgentsMobileHost, type AgentsMobileUiKit } from "./types.js";
export interface NewTeammateSheetContentProps {
    readonly chief: ChiefOfStaff;
    readonly spaces: readonly SpaceView[];
    readonly defaultSpaceId: number;
    readonly mode: "ask" | "manual";
    readonly onModeChange: (mode: "ask" | "manual") => void;
    readonly name: string;
    readonly onNameChange: (value: string) => void;
    readonly spaceId: number;
    readonly onSpaceIdChange: (id: number) => void;
    readonly summary: string;
    readonly onSummaryChange: (value: string) => void;
    readonly busy?: boolean;
    readonly error?: string | null;
    readonly onAskChief: (prompt: string, spaceName: string) => void;
    readonly onCreateManual: () => void;
    readonly onImport: () => void;
    readonly ui?: AgentsMobileUiKit;
}
/**
 * Conversation-first "+ New teammate" body: leads with asking the Chief of Staff,
 * with quiet secondary links for manual setup or importing a shared teammate.
 */
export declare function NewTeammateSheetContent({ chief, spaces, defaultSpaceId, mode, onModeChange, name, onNameChange, spaceId, onSpaceIdChange, summary, onSummaryChange, busy, error, onAskChief, onCreateManual, onImport, ui: uiOverride, }: NewTeammateSheetContentProps): import("react").JSX.Element;
export interface NewTeammateSheetProps {
    readonly visible: boolean;
    readonly chief: ChiefOfStaff;
    readonly spaces: readonly SpaceView[];
    readonly defaultSpaceId?: number;
    readonly onClose: () => void;
    readonly onAskChief: (prompt: string, spaceName: string) => void;
    readonly onCreated?: (agent: {
        id: string;
        name: string;
    }) => void;
    readonly onImport: () => void;
    readonly host?: AgentsMobileHost;
}
/** Bottom sheet for adding a teammate, leading with a conversation with the Chief of Staff. */
export declare function NewTeammateSheet({ visible, chief, spaces, defaultSpaceId, onClose, onAskChief, onCreated, onImport, host: hostOverride, }: NewTeammateSheetProps): import("react").JSX.Element;
