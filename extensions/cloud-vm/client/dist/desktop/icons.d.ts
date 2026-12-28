import type { CSSProperties } from "react";
export type CloudVmIconName = "shield-check" | "play" | "moon" | "monitor" | "hand" | "undo" | "x";
export interface CloudVmIconProps {
    name: CloudVmIconName;
    size?: number;
    style?: CSSProperties;
}
export declare function CloudVmIcon({ name, size, style }: CloudVmIconProps): import("react").JSX.Element;
