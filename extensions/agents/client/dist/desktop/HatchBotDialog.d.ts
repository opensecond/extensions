import { type AgentsDesktopHost, type AgentsDesktopUiKit } from "./types.js";
export interface BotHatchedBlockData {
    kind: "bot_hatched";
    agentId: string;
    name: string;
    avatar?: string | null;
    accent?: string | null;
    purpose: string;
    dmRoomId?: number | null;
    suggestedConnector?: string | null;
}
export declare const HATCH_SUGGESTION_CHIPS: readonly string[];
/** Safely normalizes a raw flat or `{ kind, payload }` `bot_hatched` message block. */
export declare function parseBotHatchedBlock(raw: unknown): BotHatchedBlockData | null;
export interface BotHatchedCardProps {
    payload: unknown;
    onOpenRoom?: (roomId: number) => void;
    onOpenConnections?: () => void;
    onLater?: () => void;
    testIdPrefix?: string;
    ui?: Partial<AgentsDesktopUiKit>;
}
/** Inline confirmation card rendered after hatching a new bot. */
export declare function BotHatchedCard({ payload, onOpenRoom, onOpenConnections, onLater, testIdPrefix, ui: uiOverride, }: BotHatchedCardProps): import("react").JSX.Element | null;
export interface HatchBotDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    roomId?: number | null;
    host?: AgentsDesktopHost;
    ui?: Partial<AgentsDesktopUiKit>;
}
/** Zero-form bot creation dialog triggered from the `+ New bot` footer in the `@` mention list. */
export declare function HatchBotDialog({ open, onOpenChange, roomId, host: hostOverride, ui: uiOverride }: HatchBotDialogProps): import("react").JSX.Element;
