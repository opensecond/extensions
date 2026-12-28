import type { BrowserMobileUiKit } from "./BrowserBar.js";
/** Banner rendered when the remote browser page asks for a file upload. */
export declare function FileRequestNote({ uiKit, onUploadFile, onSent, }: {
    readonly uiKit: BrowserMobileUiKit;
    readonly onUploadFile?: (uri: string, name: string) => Promise<void>;
    readonly onSent: () => void;
}): import("react").JSX.Element;
