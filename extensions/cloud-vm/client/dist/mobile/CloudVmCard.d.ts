import type { CloudVmSnapshot } from "@opensecond/api-types";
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
export declare function CloudVmCard({ vm, ui, busy, onWake, onSleep, onOpenScreen }: CloudVmCardProps): import("react").JSX.Element;
