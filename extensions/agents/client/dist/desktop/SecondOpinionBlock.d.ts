import { type AgentsDesktopHost, type AgentsDesktopUiKit } from "./types.js";
/** A teammate's second opinion on an answer (W4.3): who gave it, who asked, and what it says. */
export interface SecondOpinionBlock {
    teammate: {
        id: string;
        name: string;
    };
    /** Who asked for it ("you"). */
    askedBy?: string | null;
    /** Markdown. */
    text: string;
}
export interface SecondOpinionCardProps {
    block: SecondOpinionBlock;
    roomId: number;
    host?: AgentsDesktopHost;
    ui?: Partial<AgentsDesktopUiKit>;
}
/**
 * The chips under an answer ("Second opinion", "Why?") and the second opinion they open. Both views stay in the thread;
 * going with one says so in the chat.
 */
export declare function SecondOpinionCard({ block, roomId, host: hostOverride, ui: uiOverride }: SecondOpinionCardProps): import("react").JSX.Element;
