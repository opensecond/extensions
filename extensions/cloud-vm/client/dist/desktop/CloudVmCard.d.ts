import type { CloudVmSnapshot } from "@opensecond/api-types";
export interface CloudVmCardProps {
    vm: CloudVmSnapshot;
    busy?: boolean;
    onWake: (id: string) => void;
    onSleep: (id: string, mode: "display" | "hibernate") => void;
    onOpenScreen: (vm: CloudVmSnapshot) => void;
}
/** Pure React DOM Cloud VM status and action card styled with design token CSS variables. */
export declare function CloudVmCard({ vm, busy, onWake, onSleep, onOpenScreen }: CloudVmCardProps): import("react").JSX.Element;
