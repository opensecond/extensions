import type { HostNavigation, HostUiBridge } from "@opensecond/client-kernel";
import { type DiaryBook } from "../model.js";
import type { DiaryMobileUiKit, QuickNoteHeaderOptions } from "./DiaryScreen.js";
/** Props accepted by the colocated mobile [`QuickNoteScreen`] component. */
export interface QuickNoteScreenProps {
    readonly uiKit: DiaryMobileUiKit;
    readonly uid: string | null;
    readonly book: DiaryBook;
    readonly navigation: HostNavigation;
    readonly ui: HostUiBridge;
    readonly onSaveNote: (text: string, uid: string | null) => void;
    readonly onRemoveNote: (uid: string) => void;
    readonly onKeepDraft: (text: string) => void;
    readonly onRefreshNotes?: () => void;
    readonly onSetHeaderOptions?: (options: QuickNoteHeaderOptions) => void;
    readonly now?: Date;
}
/**
 * Mobile Quick Note / Edit Note screen: preserves unsaved quick-note drafts across close/background, enforces note
 * length limits, confirms destructive deletion via `HostUiBridge.confirm`, and lists today's notes underneath.
 */
export declare function QuickNoteScreen({ uiKit, uid, book, navigation, ui, onSaveNote, onRemoveNote, onKeepDraft, onRefreshNotes, onSetHeaderOptions, now, }: QuickNoteScreenProps): import("react").JSX.Element;
