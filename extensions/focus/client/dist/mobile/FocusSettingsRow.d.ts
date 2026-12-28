import type { FocusConfigUpdate, FocusConfigView } from "@opensecond/api-types";
import type { HostNavigation } from "@opensecond/client-kernel/host";
import { type FocusMobileNavigationTarget, type FocusMobileUiKit } from "./FocusScreen.js";
/** Props for the Mobile Settings -> Connections Focus summary row. */
export interface FocusSettingsRowProps {
    readonly ui: FocusMobileUiKit;
    readonly group?: string;
    readonly config: {
        readonly data?: FocusConfigView;
    };
    readonly turnOn: {
        readonly isPending: boolean;
        readonly mutate: (update: FocusConfigUpdate) => void;
    };
    readonly onNavigate?: (target: FocusMobileNavigationTarget) => void;
    readonly navigation?: HostNavigation;
}
/** Settings -> Connections row for Focus: status summary, navigation to Focus screen, and one-tap turn-on while off. */
export declare function FocusSettingsRow({ ui, group, config, turnOn, onNavigate, navigation }: FocusSettingsRowProps): import("react").JSX.Element | null;
export default FocusSettingsRow;
