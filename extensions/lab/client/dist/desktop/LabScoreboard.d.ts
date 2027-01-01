import type { LabScoreboard } from "../model.js";
export interface LabScoreboardViewProps {
    readonly board: LabScoreboard;
}
/** Scoreboard panel showing gate metrics, calibration thresholds, and baseline precision lift. */
export declare function LabScoreboardView({ board }: LabScoreboardViewProps): import("react").JSX.Element;
