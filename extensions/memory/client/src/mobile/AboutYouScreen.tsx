import { useCallback, useState, useSyncExternalStore, type ComponentType, type ReactNode } from "react";
import type { Fact, FactsPage, SettingsChange, TrialRule } from "@opensecond/api-types";
import {
  CantKeepEarly,
  categoryChips,
  changeProblem,
  decideBy,
  factGroups,
  forgetEverywhere,
  groupsShown,
  learningFold,
  lessonText,
  lessonsToReview,
  searchPlaceholder,
  toConfirm,
  toConfirmFooter,
  trialsShown,
  whyIKnow,
  type CategoryChip,
  type LearningFoldStore,
} from "../aboutYou.js";

/** Native style object passed to host-supplied mobile UI primitives. */
export type MemoryNativeStyle =
  Readonly<Record<string, unknown>> | readonly (Readonly<Record<string, unknown>> | null | undefined | false)[];

/** Theme color palette subset consumed by mobile Memory screens. */
export interface MemoryMobileThemeColors {
  readonly accent: string;
  readonly border: string;
  readonly danger: string;
  readonly onPrimary: string;
  readonly primary: string;
  readonly surface: string;
  readonly surfaceRaised: string;
  readonly textSecondary: string;
  readonly textTertiary: string;
  readonly warning: string;
}

/** Theme tokens injected by the mobile host into Memory screens. */
export interface MemoryMobileTheme {
  readonly colors: MemoryMobileThemeColors;
  readonly radius: {
    readonly sm: number;
    readonly md: number;
    readonly lg: number;
    readonly pill: number;
  };
  readonly spacing: {
    readonly xs: number;
    readonly sm: number;
    readonly md: number;
    readonly lg: number;
  };
  readonly minTap?: number;
}

/** Host native primitives and theme injected into mobile Memory screens. */
export interface MemoryMobileUiKit {
  readonly theme: MemoryMobileTheme;
  readonly minTap?: number;
  readonly View: ComponentType<{
    readonly testID?: string;
    readonly style?: MemoryNativeStyle;
    readonly children?: ReactNode;
  }>;
  readonly Pressable: ComponentType<{
    readonly testID?: string;
    readonly onPress?: () => void;
    readonly accessibilityRole?: string;
    readonly accessibilityLabel?: string;
    readonly accessibilityHint?: string;
    readonly accessibilityState?: {
      readonly expanded?: boolean;
      readonly selected?: boolean;
      readonly disabled?: boolean;
    };
    readonly hitSlop?: number | { readonly top?: number; readonly bottom?: number; readonly left?: number; readonly right?: number };
    readonly style?: MemoryNativeStyle | ((state: { readonly pressed: boolean }) => MemoryNativeStyle);
    readonly children?: ReactNode;
  }>;
  readonly ScrollView: ComponentType<{
    readonly horizontal?: boolean;
    readonly showsHorizontalScrollIndicator?: boolean;
    readonly contentContainerStyle?: MemoryNativeStyle;
    readonly children?: ReactNode;
  }>;
  readonly Screen: ComponentType<{
    readonly scroll?: boolean;
    readonly refreshing?: boolean;
    readonly onRefresh?: () => void;
    readonly children?: ReactNode;
  }>;
  readonly Section: ComponentType<{
    readonly title: string;
    readonly count?: number;
    readonly footer?: string;
    readonly children?: ReactNode;
  }>;
  readonly Text: ComponentType<{
    readonly variant?: string;
    readonly tone?: string;
    readonly weight?: string;
    readonly selectable?: boolean;
    readonly style?: MemoryNativeStyle;
    readonly children?: ReactNode;
  }>;
  readonly TextField: ComponentType<{
    readonly value: string;
    readonly onChangeText: (text: string) => void;
    readonly placeholder?: string;
    readonly accessibilityLabel?: string;
    readonly autoCorrect?: boolean;
    readonly multiline?: boolean;
  }>;
  readonly Button: ComponentType<{
    readonly label: string;
    readonly onPress: () => void;
    readonly disabled?: boolean;
    readonly variant?: string;
    readonly icon?: string;
  }>;
  readonly Toggle: ComponentType<{
    readonly value: boolean;
    readonly onChange: (value: boolean) => void;
    readonly label: string;
  }>;
  readonly ListRow: ComponentType<{
    readonly title: string;
    readonly trailing?: ReactNode;
  }>;
  readonly Icon: ComponentType<{
    readonly name: string;
    readonly size?: number;
    readonly color?: string;
    readonly accessibilityLabel?: string;
  }>;
  readonly EmptyState: ComponentType<{
    readonly icon?: string;
    readonly title: string;
    readonly message: string;
    readonly action?: ReactNode;
  }>;
  readonly ErrorState: ComponentType<{
    readonly message: string;
    readonly onRetry: () => void;
  }>;
  readonly Loading: ComponentType<{
    readonly label?: string;
  }>;
}

/** Mutation state and trigger injected by the mobile host for fact and trial updates. */
export interface MemoryFactChangeState {
  readonly mutate: (change: SettingsChange, options?: { readonly onSuccess?: () => void }) => void;
  readonly isPending?: boolean;
  readonly isError?: boolean;
  readonly error?: Error | null;
}

/** Confirmation prompt request passed to [`MemoryMobileHost.confirm`]. */
export interface MemoryConfirmRequest {
  readonly title: string;
  readonly message: string;
  readonly cancelLabel?: string;
  readonly confirmLabel: string;
  readonly destructive?: boolean;
}

/** Host capabilities injected by the mobile shell into [`AboutYouScreen`] and [`FactScreen`]. */
export interface MemoryMobileHost {
  readonly hasServer?: boolean;
  readonly data?: FactsPage;
  readonly isPending?: boolean;
  readonly isError?: boolean;
  readonly error?: Error | string | null;
  readonly refreshing?: boolean;
  readonly onRefresh?: () => void | Promise<void>;
  readonly change: MemoryFactChangeState;
  readonly inlineChange?: MemoryFactChangeState;
  readonly openFact?: (factId: string) => void;
  readonly goBack?: () => void;
  readonly setTitle?: (title: string) => void;
  readonly confirm: (request: MemoryConfirmRequest) => Promise<boolean> | boolean;
  readonly foldStore?: LearningFoldStore;
  readonly formatShortDate?: (isoInstant: string) => string | null;
}

/** Props accepted by the colocated mobile [`AboutYouScreen`] component. */
export interface AboutYouScreenProps {
  readonly uiKit: MemoryMobileUiKit;
  readonly host: MemoryMobileHost;
}

function defaultFormatShortDate(instant: string | null | undefined): string | null {
  if (!instant) return null;
  const ms = Date.parse(instant);
  if (Number.isNaN(ms)) return null;
  return new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

function toErrorObject(error: Error | string | null | undefined): Error {
  if (error instanceof Error) return error;
  return new Error(typeof error === "string" && error.length > 0 ? error : "Could not load facts");
}

/**
 * What your assistant knows about you. Under the search, "Learning from you" folded into one line: the lessons from your
 * corrections, each to keep or drop before its days are up. Then "To confirm": what your assistant kept from someone else's
 * message, unused until you confirm it. Then the facts by category, with a chip per category to narrow them; a tap (or the
 * pencil) fixes a fact, the bin forgets it everywhere after asking once.
 */
export function AboutYouScreen({ uiKit, host }: AboutYouScreenProps) {
  const { EmptyState, ErrorState, Loading, Screen, Section, Text, TextField } = uiKit;
  const hasServer = host.hasServer ?? true;
  const [query, setQuery] = useState("");
  const [chip, setChip] = useState<string | null>(null);
  const foldStore = host.foldStore ?? learningFold;
  const subscribeFold = useCallback((listener: () => void) => foldStore.subscribe(listener), [foldStore]);
  const foldState = useSyncExternalStore(
    subscribeFold,
    () => foldStore.getState(),
    () => foldStore.getState(),
  );
  const formatDate = host.formatShortDate ?? defaultFormatShortDate;

  if (!hasServer) {
    return (
      <Screen>
        <EmptyState
          icon="person-circle-outline"
          title="Link a Home computer"
          message="Your assistant learns facts and lessons about you once a Home computer is linked."
        />
      </Screen>
    );
  }
  if (host.isPending) return <Loading />;
  if (host.isError) {
    const err = toErrorObject(host.error);
    return (
      <ErrorState
        message={err.message}
        onRetry={() => {
          Promise.resolve(host.onRefresh?.()).catch(() => undefined);
        }}
      />
    );
  }

  const page: FactsPage = host.data ?? { facts: [], trials: [] };
  const groups = factGroups(page.facts, query);
  const chips = categoryChips(page.facts, query);
  const shown = groupsShown(groups, chip);
  const active = shown.length === groups.length ? null : chip;
  const trials = trialsShown(page.trials ?? [], query);
  const waiting = toConfirm(page.facts, query);

  const forget = (fact: Fact) => {
    Promise.resolve(
      host.confirm({
        title: `Forget "${fact.title}" everywhere?`,
        message: forgetEverywhere,
        cancelLabel: "Cancel",
        confirmLabel: "Forget",
        destructive: true,
      }),
    )
      .then((confirmed) => {
        if (confirmed) host.change.mutate({ factDrop: fact.id });
      })
      .catch(() => undefined);
  };

  const drop = (rule: TrialRule) => {
    Promise.resolve(
      host.confirm({
        title: "Drop this lesson?",
        message: "Your assistant stops following it.",
        cancelLabel: "Cancel",
        confirmLabel: "Drop",
        destructive: true,
      }),
    )
      .then((confirmed) => {
        if (confirmed) host.change.mutate({ trialDrop: rule.id });
      })
      .catch(() => undefined);
  };

  const nothingYet = groups.length === 0 && (page.trials ?? []).length === 0 && query.trim() === "";
  const changeError = host.change.isError && host.change.error ? host.change.error : null;

  return (
    <Screen
      scroll
      refreshing={host.refreshing}
      onRefresh={
        host.onRefresh
          ? () => {
              Promise.resolve(host.onRefresh?.()).catch(() => undefined);
            }
          : undefined
      }
    >
      <TextField
        value={query}
        onChangeText={setQuery}
        placeholder={searchPlaceholder}
        accessibilityLabel={searchPlaceholder}
        autoCorrect={false}
      />
      {nothingYet ? (
        <EmptyState
          icon="person-circle-outline"
          title="Nothing yet"
          message="As your assistant learns about you, short facts show up here, and you can fix or forget any of them."
        />
      ) : null}
      {changeError ? (
        <Text variant="footnote" tone={changeError instanceof CantKeepEarly ? "secondary" : "danger"}>
          {changeProblem(changeError)}
        </Text>
      ) : null}
      {trials.length > 0 ? (
        <LearningFromYou
          uiKit={uiKit}
          trials={trials}
          open={foldState.open}
          onToggle={foldState.toggle}
          onKeep={(rule) => host.change.mutate({ trialKeep: rule.id })}
          onDrop={drop}
          formatDate={formatDate}
        />
      ) : null}
      {waiting.length > 0 ? (
        <Section title="To confirm" count={waiting.length} footer={toConfirmFooter}>
          {waiting.map((fact) => (
            <FactRow
              key={fact.id}
              uiKit={uiKit}
              fact={fact}
              onEdit={() => host.openFact?.(fact.id)}
              onForget={() => forget(fact)}
              onConfirm={() => host.change.mutate({ factConfirm: fact.id })}
              formatDate={formatDate}
            />
          ))}
        </Section>
      ) : null}
      {groups.length > 0 ? <Chips uiKit={uiKit} chips={chips} active={active} onChoose={setChip} /> : null}
      {shown.map((group) => (
        <Section key={group.key} title={group.name} count={group.facts.length}>
          {group.facts.map((fact) => (
            <FactRow
              key={fact.id}
              uiKit={uiKit}
              fact={fact}
              onEdit={() => host.openFact?.(fact.id)}
              onForget={() => forget(fact)}
              formatDate={formatDate}
            />
          ))}
        </Section>
      ))}
      {groups.length === 0 && trials.length === 0 && query.trim() !== "" ? (
        <Text tone="secondary">Nothing matches “{query.trim()}”.</Text>
      ) : null}
    </Screen>
  );
}

interface LearningProps {
  readonly uiKit: MemoryMobileUiKit;
  readonly trials: readonly TrialRule[];
  readonly open: boolean;
  readonly onToggle: () => void;
  readonly onKeep: (rule: TrialRule) => void;
  readonly onDrop: (rule: TrialRule) => void;
  readonly formatDate: (instant: string) => string | null;
}

/** "Learning from you": one line with how many lessons wait and the day to decide by, opening in place to each lesson. */
function LearningFromYou({ uiKit, trials, open, onToggle, onKeep, onDrop, formatDate }: LearningProps) {
  const { colors, radius, spacing } = uiKit.theme;
  const minTap = uiKit.minTap ?? uiKit.theme.minTap ?? 44;
  const { Icon, Pressable, Text, View } = uiKit;
  const by = decideBy(trials);
  const byDay = by ? formatDate(by) : null;
  const summary = [lessonsToReview(trials.length), byDay ? `decide by ${byDay}` : null].filter(Boolean).join(" · ");
  return (
    <View style={{ backgroundColor: colors.surface, borderRadius: radius.lg, overflow: "hidden" }}>
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityLabel={`Learning from you, ${summary}`}
        accessibilityState={{ expanded: open }}
        style={({ pressed }) => ({
          minHeight: minTap,
          flexDirection: "row",
          alignItems: "center",
          gap: spacing.sm,
          paddingHorizontal: spacing.lg,
          paddingVertical: spacing.sm,
          backgroundColor: pressed ? colors.surfaceRaised : colors.surface,
        })}
      >
        <Icon name={open ? "chevron-down" : "chevron-forward"} size={16} color={colors.textTertiary} />
        <View style={{ flex: 1 }}>
          <Text variant="callout" weight="600">
            Learning from you
          </Text>
          <Text variant="footnote" tone="secondary">
            {summary}
          </Text>
        </View>
      </Pressable>
      {open
        ? trials.map((rule) => (
            <View key={rule.id} style={{ borderTopWidth: 1, borderTopColor: colors.border }}>
              <LessonRow uiKit={uiKit} rule={rule} onKeep={() => onKeep(rule)} onDrop={() => onDrop(rule)} formatDate={formatDate} />
            </View>
          ))
        : null}
    </View>
  );
}

/** A lesson: your own words as a quote, the lesson in plain words, until when it's on trial, Keep and Drop. */
function LessonRow({
  uiKit,
  rule,
  onKeep,
  onDrop,
  formatDate,
}: {
  readonly uiKit: MemoryMobileUiKit;
  readonly rule: TrialRule;
  readonly onKeep: () => void;
  readonly onDrop: () => void;
  readonly formatDate: (instant: string) => string | null;
}) {
  const { colors, radius, spacing } = uiKit.theme;
  const minTap = uiKit.minTap ?? uiKit.theme.minTap ?? 44;
  const { Pressable, Text, View } = uiKit;
  const ends = formatDate(rule.ends);
  const said = rule.said.trim();
  const lesson = lessonText(rule);
  return (
    <View style={{ padding: spacing.lg, gap: spacing.sm }}>
      {said ? (
        <View style={{ borderLeftWidth: 2, borderLeftColor: colors.accent, paddingLeft: spacing.md }}>
          <Text style={{ fontStyle: "italic" }}>“{said}”</Text>
        </View>
      ) : null}
      <Text tone={said ? "secondary" : "primary"}>{lesson}</Text>
      <Text variant="caption" tone="tertiary">
        On trial until {ends ?? "?"}. If you don&rsquo;t choose, your assistant keeps it then, unless the same mistake came back.
      </Text>
      <View style={{ flexDirection: "row", gap: spacing.sm }}>
        {(
          [
            ["Keep", onKeep, "primary", `Keep the lesson: ${lesson}`],
            ["Drop", onDrop, "danger", `Drop the lesson: ${lesson}`],
          ] as const
        ).map(([label, onPress, tone, a11y]) => (
          <Pressable
            key={label}
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={a11y}
            style={({ pressed }) => ({
              minHeight: minTap,
              paddingHorizontal: spacing.lg,
              justifyContent: "center",
              borderRadius: radius.md,
              borderWidth: 1,
              borderColor: colors.border,
              backgroundColor: pressed ? colors.surfaceRaised : colors.surface,
            })}
          >
            <Text variant="callout" weight="600" tone={tone}>
              {label}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

/** The category chips: All, then each category and how many; the chosen one filled. */
function Chips({
  uiKit,
  chips,
  active,
  onChoose,
}: {
  readonly uiKit: MemoryMobileUiKit;
  readonly chips: readonly CategoryChip[];
  readonly active: string | null;
  readonly onChoose: (key: string | null) => void;
}) {
  const { colors, radius, spacing } = uiKit.theme;
  const { Pressable, ScrollView, Text } = uiKit;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
      {chips.map((chip) => {
        const chosen = chip.key === active;
        return (
          <Pressable
            key={chip.key ?? "all"}
            onPress={() => onChoose(chip.key)}
            accessibilityRole="button"
            accessibilityLabel={`${chip.label}: ${chip.count} facts`}
            accessibilityState={{ selected: chosen }}
            hitSlop={{ top: 6, bottom: 6 }}
            style={{
              minHeight: 32,
              justifyContent: "center",
              paddingHorizontal: spacing.md,
              borderRadius: radius.pill,
              borderWidth: 1,
              borderColor: chosen ? colors.primary : colors.border,
              backgroundColor: chosen ? colors.primary : colors.surface,
            }}
          >
            <Text variant="footnote" weight="600" style={{ color: chosen ? colors.onPrimary : colors.textSecondary }}>
              {chip.key === null ? chip.label : `${chip.label} ${chip.count}`}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** A small square button with an icon, as tall as a tap needs. */
function RowButton({
  uiKit,
  icon,
  label,
  onPress,
  color,
}: {
  readonly uiKit: MemoryMobileUiKit;
  readonly icon: string;
  readonly label: string;
  readonly onPress: () => void;
  readonly color: string;
}) {
  const { colors, radius } = uiKit.theme;
  const minTap = uiKit.minTap ?? uiKit.theme.minTap ?? 44;
  const { Icon, Pressable } = uiKit;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({
        width: minTap,
        height: minTap,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: radius.sm,
        backgroundColor: pressed ? colors.surfaceRaised : "transparent",
      })}
    >
      <Icon name={icon} size={18} color={color} />
    </Pressable>
  );
}

/** A fact: a tap or the pencil fixes it, the bin forgets it; one waiting for you also has a tick to confirm it. */
function FactRow({
  uiKit,
  fact,
  onEdit,
  onForget,
  onConfirm,
  formatDate,
}: {
  readonly uiKit: MemoryMobileUiKit;
  readonly fact: Fact;
  readonly onEdit: () => void;
  readonly onForget: () => void;
  readonly onConfirm?: () => void;
  readonly formatDate: (instant: string) => string | null;
}) {
  const { colors, spacing } = uiKit.theme;
  const { Icon, Pressable, Text, View } = uiKit;
  const updated = fact.updated ? formatDate(fact.updated) : null;
  const meta = [whyIKnow(fact) ?? fact.source, updated].filter(Boolean).join(" · ");
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-start", backgroundColor: colors.surface }}>
      <Pressable
        onPress={onEdit}
        accessibilityRole="button"
        accessibilityLabel={`${fact.title}: ${fact.text}`}
        accessibilityHint="Fix it"
        style={({ pressed }) => ({
          flex: 1,
          paddingVertical: spacing.lg,
          paddingLeft: spacing.lg,
          gap: spacing.xs,
          backgroundColor: pressed ? colors.surfaceRaised : colors.surface,
        })}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
          <Text variant="callout" weight="600">
            {fact.title}
          </Text>
          {fact.profile === "pin" ? (
            <Icon name="pin" size={13} color={colors.textTertiary} accessibilityLabel="Always in what your assistant knows" />
          ) : null}
          {fact.important ? (
            <Icon name="notifications" size={13} color={colors.warning} accessibilityLabel="Tells you right away when they write" />
          ) : null}
        </View>
        {fact.text ? <Text>{fact.text}</Text> : null}
        {fact.now ? (
          <Text variant="footnote" tone="secondary">
            Now: {fact.now}
          </Text>
        ) : null}
        {meta ? (
          <Text variant="caption" tone="tertiary">
            {meta}
          </Text>
        ) : null}
      </Pressable>
      <View style={{ flexDirection: "row", paddingTop: spacing.sm, paddingRight: spacing.xs }}>
        {onConfirm ? (
          <RowButton
            uiKit={uiKit}
            icon="checkmark-circle-outline"
            label={`Confirm ${fact.title}`}
            onPress={onConfirm}
            color={colors.primary}
          />
        ) : null}
        <RowButton uiKit={uiKit} icon="create-outline" label={`Edit ${fact.title}`} onPress={onEdit} color={colors.textSecondary} />
        <RowButton uiKit={uiKit} icon="trash-outline" label={`Forget ${fact.title}`} onPress={onForget} color={colors.danger} />
      </View>
    </View>
  );
}
