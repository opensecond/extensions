import type { CloudVmSnapshot } from "@opensecond/api-types";
import { canSleepCloudVm, canWakeCloudVm, formatCloudVmStatus } from "../model.js";
import type { CloudVmMobileUiKit } from "./types.js";

export interface CloudVmCardProps {
  vm: CloudVmSnapshot;
  ui: CloudVmMobileUiKit;
  busy?: boolean;
  onWake: (id: string) => void;
  onSleep: (id: string) => void;
  onOpenScreen: (vm: CloudVmSnapshot) => void;
}

/** Platform-neutral Mobile Cloud VM card rendered through injected native UI kit primitives. */
export function CloudVmCard({ vm, ui, busy = false, onWake, onSleep, onOpenScreen }: CloudVmCardProps) {
  const { View, Text, Card, Chip, Button, theme } = ui;
  const { spacing } = theme;
  const status = formatCloudVmStatus(vm.state);

  return (
    <Card testID={`cloud-vm-card-${vm.id}`}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm }}>
        <View style={{ flex: 1 }}>
          <Text variant="headline">{vm.hostname}</Text>
          <Text variant="caption" tone="secondary">
            {`${vm.encryptionMode.replace(/_/g, " ")} · ${vm.activeViewers === 1 ? "1 viewer" : `${vm.activeViewers} viewers`}`}
          </Text>
        </View>
        <Chip testID={`cloud-vm-state-${vm.id}`} label={status.label} tone={status.tone} />
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }}>
        {vm.zeroOpenPorts ? <Chip label="Zero open ports" tone="muted" icon="shield-checkmark-outline" /> : null}
        {vm.displayBind ? <Chip label={vm.displayBind} tone="muted" /> : null}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        {canWakeCloudVm(vm.state) ? (
          <Button
            testID={`cloud-vm-wake-${vm.id}`}
            label="Wake"
            icon="play-circle-outline"
            variant="secondary"
            disabled={busy}
            onPress={() => onWake(vm.id)}
          />
        ) : null}
        {canSleepCloudVm(vm.state) ? (
          <Button
            testID={`cloud-vm-sleep-${vm.id}`}
            label="Sleep"
            icon="moon-outline"
            variant="secondary"
            disabled={busy}
            onPress={() => onSleep(vm.id)}
          />
        ) : null}
        {vm.hasDisplay ? (
          <Button
            testID={`cloud-vm-screen-${vm.id}`}
            label="Live Screen"
            icon="desktop-outline"
            disabled={busy}
            onPress={() => onOpenScreen(vm)}
          />
        ) : null}
      </View>
    </Card>
  );
}
