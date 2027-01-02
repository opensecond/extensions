import { type AgentsMobileHost, type AgentsMobileUiKit } from "./types.js";
export interface QuickToDeepDialProps {
    readonly value: 0 | 1 | 2 | 3 | 4;
    readonly disabled?: boolean;
    readonly isDark: boolean;
    readonly onChange: (next: 0 | 1 | 2 | 3 | 4) => void;
    readonly testID?: string;
    readonly ui?: AgentsMobileUiKit;
    readonly host?: AgentsMobileHost;
}
/**
 * Tactile 5-stop Quick-to-Deep pill dial for the agent model picker.
 * Supports direct stop taps, host haptic detents, and screen-reader adjustable actions
 * without direct `react-native` PanResponder or `expo-haptics` imports.
 */
export declare function QuickToDeepDial({ value, disabled, isDark, onChange, testID, ui: uiOverride, host: hostOverride, }: QuickToDeepDialProps): import("react").JSX.Element;
