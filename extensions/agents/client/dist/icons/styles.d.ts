export type BotHairstyleRow = "tufts" | "haircuts" | "airy" | "nature" | "playful";
export type BotHairstyleCode = "A1" | "A2" | "A3" | "A4" | "A5" | "B1" | "B2" | "B3" | "B4" | "B5" | "C1" | "C2" | "C3" | "C4" | "C5" | "D1" | "D2" | "D3" | "D4" | "D5" | "E1" | "E2" | "E3" | "E4" | "E5";
export interface BotHairstyle {
    readonly code: BotHairstyleCode;
    readonly slug: string;
    readonly name: string;
    readonly row: BotHairstyleRow;
    /** SVG path drawn behind the r=35 body disc in the native coordinate frame. */
    readonly path: string;
    /** Visual midpoint of the body disc union hair path, for centered square framing. */
    readonly center: Readonly<{
        x: number;
        y: number;
    }>;
}
export declare const BOT_HAIRSTYLE_CODES: readonly BotHairstyleCode[];
export declare const BOT_HAIRSTYLES: Readonly<Record<BotHairstyleCode, BotHairstyle>>;
export declare const BOT_HAIRSTYLE_LIST: readonly BotHairstyle[];
