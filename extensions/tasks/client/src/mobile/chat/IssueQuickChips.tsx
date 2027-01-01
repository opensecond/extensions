import { resolveTasksMobileTheme, useOptionalTasksMobileHost, type TasksMobileUiKit } from "../host.js";

/** Props for [`IssueQuickChips`]. */
export interface IssueQuickChipsProps {
  readonly ui?: TasksMobileUiKit;
  readonly chips: readonly string[];
  readonly onPick: (chip: string) => void;
}

/** Horizontal quick-ask chip strip rendered above the composer inside `# issues`. */
export function IssueQuickChips({ ui: uiProp, chips, onPick }: IssueQuickChipsProps) {
  const host = useOptionalTasksMobileHost();
  const ui = uiProp ?? host?.ui;
  if (!ui || chips.length === 0) return null;
  const theme = resolveTasksMobileTheme(ui.theme);

  return (
    <ui.ScrollView
      horizontal
      testID="issues-quick-chips"
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{
        paddingHorizontal: theme.spacing.md,
        paddingBottom: theme.spacing.sm,
        gap: theme.spacing.sm,
        flexDirection: "row",
        alignItems: "center",
      }}
    >
      {chips.map((chip) => (
        <ui.Pressable
          key={chip}
          testID={`issues-quick-chip-${chip}`}
          onPress={() => onPick(chip)}
          accessibilityRole="button"
          accessibilityLabel={chip}
          style={({ pressed }) => ({
            height: 38,
            borderRadius: theme.radius.pill,
            borderWidth: 1,
            borderColor: theme.colors.borderDefault,
            backgroundColor: theme.colors.surface,
            justifyContent: "center",
            paddingHorizontal: 15,
            opacity: pressed ? 0.7 : 1,
          })}
        >
          <ui.Text numberOfLines={1} style={{ fontSize: 14, lineHeight: 18, fontWeight: "600", color: theme.colors.text }}>
            {chip}
          </ui.Text>
        </ui.Pressable>
      ))}
    </ui.ScrollView>
  );
}

export default IssueQuickChips;
