import { useState } from "react";
import type { BrowserMobileUiKit, BrowserPickedFile } from "./BrowserBar.js";

function defaultUploadName(picked: BrowserPickedFile, nowMs: number): string {
  const name = picked.name?.trim();
  if (name) return name;
  return `upload-${nowMs}`;
}

/** Banner rendered when the remote browser page asks for a file upload. */
export function FileRequestNote({
  uiKit,
  onUploadFile,
  onSent,
}: {
  readonly uiKit: BrowserMobileUiKit;
  readonly onUploadFile?: (uri: string, name: string) => Promise<void>;
  readonly onSent: () => void;
}) {
  const { colors, radius, spacing } = uiKit.theme;
  const { View, Icon, Text, Button, ActionSheet, filePicker, validateUploadUri, formatUploadName } = uiKit;
  const [choosing, setChoosing] = useState(false);
  const [sending, setSending] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  const send = async (picked: BrowserPickedFile | null) => {
    if (!picked) return;
    if (!onUploadFile) {
      setFailed("File upload isn't available here.");
      return;
    }
    const name = formatUploadName ? formatUploadName(picked, Date.now()) : defaultUploadName(picked, Date.now());
    const refused = validateUploadUri?.(picked.uri) ?? null;
    if (refused) {
      setFailed(refused);
      return;
    }
    setSending(name);
    setFailed(null);
    try {
      await onUploadFile(picked.uri, name);
      onSent();
    } catch {
      setFailed("It didn't go up. Try again.");
    } finally {
      setSending(null);
    }
  };

  const pickPhoto = () => {
    if (!filePicker) {
      setFailed("Photo picker isn't available here.");
      return;
    }
    filePicker
      .pickPhoto()
      .then((picked) => send(picked))
      .catch(() => setFailed("It didn't go up. Try again."));
  };

  const pickFile = () => {
    if (!filePicker) {
      setFailed("File picker isn't available here.");
      return;
    }
    filePicker
      .pickFile()
      .then((picked) => send(picked))
      .catch(() => setFailed("It didn't go up. Try again."));
  };

  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
        padding: spacing.sm,
        paddingLeft: spacing.md,
        borderRadius: radius.lg,
        backgroundColor: colors.surface,
      }}
    >
      <Icon name="attach" color={colors.working} />
      <Text variant="callout" weight="500" style={{ flex: 1 }}>
        {sending ? `Sending ${sending}…` : (failed ?? "The page wants a file")}
      </Text>
      <Button label="Choose…" onPress={() => setChoosing(true)} loading={sending !== null} />
      <ActionSheet
        visible={choosing}
        actions={[
          { label: "Photos", icon: "images-outline", onPress: pickPhoto },
          { label: "Files", icon: "folder-outline", onPress: pickFile },
        ]}
        onClose={() => setChoosing(false)}
      />
    </View>
  );
}
