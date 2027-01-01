import { useLayoutEffect, useState, type ReactNode } from "react";
import type { Fact, SettingsChange } from "@opensecond/api-types";
import { forgetEverywhere, whyIKnow } from "../aboutYou.js";
import type { MemoryConfirmRequest, MemoryFactChangeState, MemoryMobileHost, MemoryMobileUiKit } from "./AboutYouScreen.js";

/** Props accepted by the colocated mobile [`FactScreen`] component. */
export interface FactScreenProps {
  readonly factId: string;
  readonly uiKit: MemoryMobileUiKit;
  readonly host: MemoryMobileHost;
}

/** Fix a fact (your assistant uses your version from then on), wake your assistant for a person's messages, or forget it. */
export function FactScreen({ factId, uiKit, host }: FactScreenProps) {
  const { EmptyState, Loading, Text } = uiKit;
  const fact = host.data?.facts.find((f) => f.id === factId);
  const close = () => host.goBack?.();
  const send = (body: SettingsChange) => host.change.mutate(body, { onSuccess: close });
  const failed =
    host.change.isError && host.change.error ? (
      <Text variant="footnote" tone="danger">
        Not saved: {host.change.error.message}
      </Text>
    ) : null;

  if (host.isPending) return <Loading />;
  if (!fact) {
    if (host.change.isPending) return <Loading />;
    return <EmptyState icon="person-circle-outline" title="Forgotten" message="Your assistant doesn't keep this one anymore." />;
  }

  return (
    <FactEditor
      uiKit={uiKit}
      fact={fact}
      send={send}
      sending={Boolean(host.change.isPending)}
      failed={failed}
      inlineChange={host.inlineChange ?? host.change}
      confirm={host.confirm}
      setTitle={(title) => host.setTitle?.(title)}
    />
  );
}

interface EditorProps {
  readonly uiKit: MemoryMobileUiKit;
  readonly fact: Fact;
  /** Sends a change; the page closes once the server takes a fix or a forget. */
  readonly send: (change: SettingsChange) => void;
  readonly sending: boolean;
  readonly failed: ReactNode;
  readonly inlineChange: MemoryFactChangeState;
  readonly confirm: (request: MemoryConfirmRequest) => Promise<boolean> | boolean;
  readonly setTitle: (title: string) => void;
}

function FactEditor({ uiKit, fact, send, sending, failed, inlineChange, confirm, setTitle }: EditorProps) {
  const { spacing } = uiKit.theme;
  const { Button, ListRow, Screen, Section, Text, TextField, Toggle, View } = uiKit;
  const [text, setText] = useState(fact.text);

  useLayoutEffect(() => setTitle(fact.title), [fact.title, setTitle]);

  const unchanged = text.trim() === "" || text.trim() === fact.text.trim();
  const save = () => send({ factSet: { id: fact.id, category: fact.category, title: fact.title, text: text.trim() } });
  const forget = () => {
    Promise.resolve(
      confirm({
        title: `Forget "${fact.title}" everywhere?`,
        message: forgetEverywhere,
        cancelLabel: "Cancel",
        confirmLabel: "Forget",
        destructive: true,
      }),
    )
      .then((confirmed) => {
        if (confirmed) send({ factDrop: fact.id });
      })
      .catch(() => undefined);
  };

  return (
    <Screen scroll>
      <View style={{ gap: spacing.sm }}>
        <TextField
          value={text}
          onChangeText={setText}
          multiline
          accessibilityLabel={`What's true about ${fact.title}`}
          placeholder="What's true"
        />
        <Text variant="footnote" tone="secondary" style={{ paddingHorizontal: spacing.xs }}>
          {whyIKnow(fact) ?? `From ${fact.source || "your assistant"}`}. Your assistant will use your version from now on.
        </Text>
        <Button label="Save" onPress={save} disabled={unchanged || sending} />
        {failed}
      </View>
      {fact.category === "people" ? (
        <Section
          title="What's going on now"
          footer="Your assistant keeps this note from your chats. Important people's messages reach it at once instead of every 15 minutes."
        >
          {fact.now ? (
            <View key="now" style={{ padding: spacing.lg }}>
              <Text selectable>{fact.now}</Text>
            </View>
          ) : null}
          <ListRow
            key="wake"
            title="Wake assistant when they write"
            trailing={
              <Toggle
                value={fact.important === true}
                onChange={(important) => inlineChange.mutate({ personSet: { id: fact.id, important } })}
                label="Wake assistant when they write"
              />
            }
          />
        </Section>
      ) : null}
      <Section
        title="What your assistant always knows"
        footer="A few lines about you are in front of your assistant every time it starts. Pin this to keep it there, or leave it out."
      >
        {fact.pending ? (
          <ListRow
            key="confirm"
            title="Waiting for you to confirm it"
            trailing={
              <Button
                label="Confirm"
                onPress={() => inlineChange.mutate({ factConfirm: fact.id })}
                disabled={Boolean(inlineChange.isPending)}
              />
            }
          />
        ) : null}
        <ListRow
          key="pin"
          title="Always keep this in mind"
          trailing={
            <Toggle
              value={fact.profile === "pin"}
              onChange={(on) => inlineChange.mutate({ factProfile: { id: fact.id, profile: on ? "pin" : null } })}
              label="Always keep this in mind"
            />
          }
        />
        <ListRow
          key="hide"
          title="Leave it out"
          trailing={
            <Toggle
              value={fact.profile === "hide"}
              onChange={(on) => inlineChange.mutate({ factProfile: { id: fact.id, profile: on ? "hide" : null } })}
              label="Leave it out"
            />
          }
        />
      </Section>
      {inlineChange !== undefined && inlineChange.isError && inlineChange.error ? (
        <Text variant="footnote" tone="danger">
          Not saved: {inlineChange.error.message}
        </Text>
      ) : null}
      <Button label="Forget this everywhere" variant="destructive" icon="trash-outline" onPress={forget} disabled={sending} />
    </Screen>
  );
}
