import type { CSSProperties } from "react";
export type OpsIconName = "bug" | "check" | "chevron-right" | "clock" | "cloud-off" | "eye" | "loader" | "rotate-ccw" | "x";
export interface OpsIconProps {
    name: OpsIconName;
    size?: number;
    style?: CSSProperties;
}
export declare function OpsIcon({ name, size, style }: OpsIconProps): import("react").JSX.Element;
