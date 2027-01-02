import type { TeammateRole } from "./cast.js";
import { type AgentsDesktopHost, type AgentsDesktopUiKit } from "./types.js";
/** A teammate with something to say that it holds until you ask (W4.3). */
export interface RaisedHand {
    id: string;
    name: string;
    role: TeammateRole;
    /** "found something", "has a different view". */
    what: string;
    /** Its own chat, where "Hear it" takes you. */
    room: number;
}
export declare const DEMO_RAISED_HANDS: readonly RaisedHand[];
export interface AddTeammateAskProps {
    name: string;
    role: TeammateRole;
    /** The chat it would join ("Home & Reno"), or null in a thread, where it joins as a guest. */
    channelLabel: string | null;
    onOnce: () => void;
    onAdd: () => void;
    ui?: Partial<AgentsDesktopUiKit>;
}
/**
 * Inline ask just above the composer when mentioning a teammate not yet in the chat.
 */
export declare function AddTeammateAsk({ name, role, channelLabel, onOnce, onAdd, ui: uiOverride }: AddTeammateAskProps): import("react").JSX.Element;
export interface MultiAgentDockProps {
    roomName: string;
    hands?: readonly RaisedHand[];
    host?: AgentsDesktopHost;
    ui?: Partial<AgentsDesktopUiKit>;
}
/**
 * Over the composer in a chat with several teammates (W4.3): the ask to add the teammate just
 * @mentioned, and the raised hands of teammates who have something to say and stay quiet until asked.
 */
export declare function MultiAgentDock({ roomName, hands, host: hostOverride, ui: uiOverride }: MultiAgentDockProps): import("react").JSX.Element;
