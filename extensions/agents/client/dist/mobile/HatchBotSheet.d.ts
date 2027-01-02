import { type AgentsMobileHost } from "./types.js";
/** Default zero-form hatch starter chips shown inside `HatchBotSheet`. */
export declare const HATCH_SUGGESTION_CHIPS: readonly string[];
/** Normalized `bot_hatched` message block returned after hatching a bot. */
export interface BotHatchedBlockData {
    readonly kind: "bot_hatched";
    readonly agentId: string;
    readonly name: string;
    readonly avatar?: string | null;
    readonly accent?: string | null;
    readonly purpose: string;
    readonly dmRoomId?: number | null;
    readonly suggestedConnector?: string | null;
}
/** Safely normalizes a raw flat or `{ kind, payload }` `bot_hatched` message block. */
export declare function parseBotHatchedBlock(raw: unknown): BotHatchedBlockData | null;
export interface HatchBotSheetProps {
    readonly visible: boolean;
    readonly onClose: () => void;
    /** Optional owning Space id sent when calling `POST /api/agents/hatch`. */
    readonly spaceId?: number;
    /** Optional room id where the inline `bot_hatched` card should be posted. */
    readonly roomId?: number;
    /** Optional custom hatch handler; defaults to `host.client.hatch(...)`. */
    readonly onHatch?: (prompt: string) => Promise<BotHatchedBlockData>;
    /** Optional callbacks for the inline hatched bot preview actions. */
    readonly onConnect?: (bot: BotHatchedBlockData) => void;
    readonly onOpenChat?: (bot: BotHatchedBlockData) => void;
    readonly onLater?: (bot: BotHatchedBlockData) => void;
    /** Optional initial hatched preview state (useful for pre-populated views/tests). */
    readonly initialHatched?: BotHatchedBlockData | null;
    readonly host?: AgentsMobileHost;
}
/** Zero-form `+ New bot` chat sheet with starter chips and an inline hatched bot preview. */
export declare function HatchBotSheet({ visible, onClose, spaceId, roomId, onHatch, onConnect, onOpenChat, onLater, initialHatched, host: hostOverride, }: HatchBotSheetProps): import("react").JSX.Element;
