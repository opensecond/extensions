import type { FocusConfigUpdate, FocusConfigView } from "@opensecond/api-types";
import type { HostNavigation } from "@opensecond/client-kernel/host";
import { focusOn, focusStatusLine, toggleUpdate, turnOnFocus } from "../model.js";
import { navigateFocusMobile, type FocusMobileNavigationTarget, type FocusMobileUiKit } from "./FocusScreen.js";

/** Props for the Mobile Settings -> Connections Focus summary row. */
export interface FocusSettingsRowProps {
  readonly ui: FocusMobileUiKit;
  readonly group?: string;
  readonly config: { readonly data?: FocusConfigView };
  readonly turnOn: {
    readonly isPending: boolean;
    readonly mutate: (update: FocusConfigUpdate) => void;
  };
  readonly onNavigate?: (target: FocusMobileNavigationTarget) => void;
  readonly navigation?: HostNavigation;
}

/** Settings -> Connections row for Focus: status summary, navigation to Focus screen, and one-tap turn-on while off. */
export function FocusSettingsRow({ ui, group, config, turnOn, onNavigate, navigation }: FocusSettingsRowProps) {
  if (group !== "connections") return null;

  const off = config.data !== undefined && !focusOn(config.data);
  return (
    <ui.View style={{ gap: ui.theme.spacing.sm }}>
      <ui.Section title="Focus">
        <ui.ListRow
          key="focus"
          icon="layers-outline"
          title="Focus"
          subtitle={config.data ? focusStatusLine(config.data.status).text : "Keeps track of what you're working on in each channel"}
          onPress={() => navigateFocusMobile({ kind: "focus" }, onNavigate, navigation)}
        />
      </ui.Section>
      {off ? <ui.Button label={turnOnFocus} loading={turnOn.isPending} onPress={() => turnOn.mutate(toggleUpdate(true))} /> : null}
    </ui.View>
  );
}

export default FocusSettingsRow;
