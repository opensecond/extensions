import type { CSSProperties } from "react";

export type CloudVmIconName = "shield-check" | "play" | "moon" | "monitor" | "hand" | "undo" | "x";

export interface CloudVmIconProps {
  name: CloudVmIconName;
  size?: number;
  style?: CSSProperties;
}

export function CloudVmIcon({ name, size = 14, style }: CloudVmIconProps) {
  const shared = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
    style: { flexShrink: 0, ...style },
  };

  switch (name) {
    case "shield-check":
      return (
        <svg {...shared}>
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          <path d="m9 12 2 2 4-4" />
        </svg>
      );
    case "play":
      return (
        <svg {...shared}>
          <polygon points="6 4 20 12 6 20 6 4" />
        </svg>
      );
    case "moon":
      return (
        <svg {...shared}>
          <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
        </svg>
      );
    case "monitor":
      return (
        <svg {...shared}>
          <rect x="2" y="3" width="20" height="14" rx="2" ry="2" />
          <line x1="8" y1="21" x2="16" y2="21" />
          <line x1="12" y1="17" x2="12" y2="21" />
        </svg>
      );
    case "hand":
      return (
        <svg {...shared}>
          <path d="M18 11V6a2 2 0 0 0-4 0" />
          <path d="M14 10V4a2 2 0 0 0-4 0v6" />
          <path d="M10 10.5V6a2 2 0 0 0-4 0v8" />
          <path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2a8 8 0 0 1-7-4l-2.6-4.4a2 2 0 0 1 3.4-2.1L8 14" />
        </svg>
      );
    case "undo":
      return (
        <svg {...shared}>
          <path d="M3 7v6h6" />
          <path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13" />
        </svg>
      );
    case "x":
      return (
        <svg {...shared}>
          <line x1="18" y1="6" x2="6" y2="18" />
          <line x1="6" y1="6" x2="18" y2="18" />
        </svg>
      );
  }
}
