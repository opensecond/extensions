import type { LabReceipt, LabVerdict } from "../model.js";
import { type LabDesktopUiKit } from "./types.js";
export interface LabReceiptCardProps {
    readonly receipt: LabReceipt;
    /** Starts open (the Math receipt and the Breakage Queue show the math at once). */
    readonly defaultOpen?: boolean;
    /** Shows the one-click label buttons. */
    readonly onLabel?: (receipt: LabReceipt, verdict: LabVerdict) => void;
    readonly labeling?: boolean;
    /** Keeps the label buttons visible while closed (the Breakage Queue); otherwise they show when opened. */
    readonly alwaysLabel?: boolean;
    readonly ui?: Pick<LabDesktopUiKit, "Badge" | "Icon">;
}
/** A gate receipt: what was decided, and (opened) the exact numbers behind it. */
export declare function LabReceiptCard({ receipt, defaultOpen, onLabel, labeling, alwaysLabel, ui, }: LabReceiptCardProps): import("react").JSX.Element;
