import { type HostHttpClient, type HostStorage, type HostUiBridge } from "@opensecond/client-kernel";
/** Props accepted by the colocated desktop [`QuickNoteModal`] component. */
export interface QuickNoteModalProps {
    readonly open: boolean;
    readonly onClose: () => void;
    readonly onOpenNotes?: () => void;
    readonly http?: HostHttpClient;
    readonly storage?: HostStorage;
    readonly ui?: HostUiBridge;
    readonly preview?: boolean;
}
/** Props accepted by the colocated desktop [`QuickNoteView`] route component. */
export interface QuickNoteViewProps {
    readonly onOpenNotes?: () => void;
    readonly http?: HostHttpClient;
    readonly storage?: HostStorage;
    readonly ui?: HostUiBridge;
    readonly preview?: boolean;
}
/** Global Quick Note capture modal (`Cmd/Ctrl+Shift+N`). */
export declare function QuickNoteModal(props: QuickNoteModalProps): import("react").JSX.Element | null;
/** Dedicated Quick Note route (`opensecond://note` / sidebar Quick Note). */
export declare function QuickNoteView(props: QuickNoteViewProps): import("react").JSX.Element;
