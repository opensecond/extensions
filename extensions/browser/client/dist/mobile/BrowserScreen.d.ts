import type { BrowserInfo, BrowserInput, BrowserSession } from "@opensecond/api-types";
import type { HostNavigation } from "@opensecond/client-kernel";
import { type BrowserMobileUiKit } from "./BrowserBar.js";
/** Props accepted by the colocated mobile [`BrowserScreen`] component. */
export interface BrowserScreenProps {
    readonly uiKit: BrowserMobileUiKit;
    readonly info: BrowserInfo;
    readonly device: string | null;
    readonly session?: BrowserSession;
    readonly sessionError?: boolean;
    readonly stateLoaded?: boolean;
    readonly inputPending?: boolean;
    readonly inputError?: string | null;
    readonly navigation: HostNavigation;
    readonly onInput: (input: BrowserInput) => void;
    readonly onResetInputError?: () => void;
    readonly onRetrySession: () => void;
    readonly onUploadFile?: (uri: string, name: string) => Promise<void>;
    readonly onFileUploaded?: () => void;
    readonly onPasteText?: () => Promise<string | null>;
    readonly nowFn?: () => number;
}
/**
 * Mobile Live Browser screen: floating chrome, status pill, rounded page card with address row and embedded live view,
 * agent badge, handoff decision card, upload prompt, typing keys, shortcuts sheet, and Take over / Give back controls.
 */
export declare function BrowserScreen({ uiKit, info, device, session, sessionError, stateLoaded, inputPending, inputError, navigation, onInput, onResetInputError, onRetrySession, onUploadFile, onFileUploaded, onPasteText, nowFn, }: BrowserScreenProps): import("react").JSX.Element;
