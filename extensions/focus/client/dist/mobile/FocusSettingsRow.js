import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { focusOn, focusStatusLine, toggleUpdate, turnOnFocus } from "../model.js";
import { navigateFocusMobile } from "./FocusScreen.js";
/** Settings -> Connections row for Focus: status summary, navigation to Focus screen, and one-tap turn-on while off. */
export function FocusSettingsRow({ ui, group, config, turnOn, onNavigate, navigation }) {
    if (group !== "connections")
        return null;
    const off = config.data !== undefined && !focusOn(config.data);
    return (_jsxs(ui.View, { style: { gap: ui.theme.spacing.sm }, children: [_jsx(ui.Section, { title: "Focus", children: _jsx(ui.ListRow, { icon: "layers-outline", title: "Focus", subtitle: config.data ? focusStatusLine(config.data.status).text : "Keeps track of what you're working on in each channel", onPress: () => navigateFocusMobile({ kind: "focus" }, onNavigate, navigation) }, "focus") }), off ? _jsx(ui.Button, { label: turnOnFocus, loading: turnOn.isPending, onPress: () => turnOn.mutate(toggleUpdate(true)) }) : null] }));
}
export default FocusSettingsRow;
