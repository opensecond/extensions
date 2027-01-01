import type { MemoryMobileHost, MemoryMobileUiKit } from "./AboutYouScreen.js";
/** Props accepted by the colocated mobile [`FactScreen`] component. */
export interface FactScreenProps {
    readonly factId: string;
    readonly uiKit: MemoryMobileUiKit;
    readonly host: MemoryMobileHost;
}
/** Fix a fact (your assistant uses your version from then on), wake your assistant for a person's messages, or forget it. */
export declare function FactScreen({ factId, uiKit, host }: FactScreenProps): import("react").JSX.Element;
