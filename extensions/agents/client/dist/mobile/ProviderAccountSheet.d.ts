import { type DialAccountInfo, type ShareableAccountOption, type SpaceAccountView } from "./modelPickerDial.js";
import { type AgentsMobileUiKit } from "./types.js";
export interface ProviderAccountSheetProps {
    readonly visible: boolean;
    readonly mode: "accounts" | "add";
    readonly agentName: string;
    readonly accountView: SpaceAccountView;
    readonly isDark: boolean;
    readonly busy?: boolean;
    readonly onClose: () => void;
    readonly onPickAccount: (spaceId: number, selected: {
        device: string;
        instanceId: string;
    } | null) => void;
    readonly onSignInAccount: (account: DialAccountInfo) => void;
    readonly onAddNewAccount: (spaceId: number) => void;
    readonly onShareAccount: (spaceId: number, option: ShareableAccountOption) => void;
    readonly ui?: AgentsMobileUiKit;
}
/**
 * Pure sheet body rendered inside `ProviderAccountSheet` and directly in UI tests.
 * Covers single-Space selection, multi-Space grouped selection, signed-out inline Sign in,
 * and Add-provider-to-Space (`Sign in to an account` / `Share <Account>`).
 */
export declare function ProviderAccountSheetContent({ mode, agentName, accountView, isDark, busy, onPickAccount, onSignInAccount, onAddNewAccount, onShareAccount, ui: uiOverride, }: Omit<ProviderAccountSheetProps, "visible" | "onClose">): import("react").JSX.Element;
/** Modal bottom sheet wrapping `ProviderAccountSheetContent` with scrim dismiss. */
export declare function ProviderAccountSheet({ visible, onClose, isDark, ui: uiOverride, ...rest }: ProviderAccountSheetProps): import("react").JSX.Element;
