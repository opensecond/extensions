/**
 * Preview Mode's Lab (no server): a small, fixed sample of receipts so the Lab can be seen and
 * tried. Labeled "Preview data" on the page; the real Lab reads `/api/lab/*`.
 */
import type { LabReplay, LabReplayRequest, LabScoreboard, LabTrace, LabTraceQuery } from "./model.js";
/** Returns a filtered preview Lab trace for offline / preview mode. */
export declare function previewTrace(query?: LabTraceQuery): LabTrace;
/** Returns a preview Lab scoreboard for offline / preview mode. */
export declare function previewScoreboard(days?: number): LabScoreboard;
/** The preview sample re-decided on confidence and posterior alone. */
export declare function previewReplay(request?: LabReplayRequest): LabReplay;
