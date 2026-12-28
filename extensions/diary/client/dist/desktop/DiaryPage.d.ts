import type { Note } from "@opensecond/api-types";
import { type HostHttpClient, type HostStorage, type HostUiBridge } from "@opensecond/client-kernel";
/** Props accepted by the colocated desktop [`DiaryPage`] view. */
export interface DiaryPageProps {
    readonly http?: HostHttpClient;
    readonly storage?: HostStorage;
    readonly ui?: HostUiBridge;
    readonly preview?: boolean;
    readonly demo?: boolean;
    readonly assistantName?: string;
    readonly onAskAboutNote?: (prompt: string, title: string, note: Note) => void;
    readonly onDemoModeChange?: (active: boolean) => void;
    readonly onNotesChanged?: (notes: readonly Note[]) => void;
    readonly syncIntervalMs?: number;
}
/**
 * Desktop Notes/Diary page: folder rail, grouped note list, reading pane with interactive to-dos, offline-first outbox
 * sync through injected `HostHttpClient`/`HostStorage`, search, Go to day, `⌘N`, and editor dialog.
 */
export declare function DiaryPage({ http, storage, ui, preview, demo: demoProp, assistantName, onAskAboutNote, onDemoModeChange, onNotesChanged, syncIntervalMs, }: DiaryPageProps): import("react").JSX.Element;
