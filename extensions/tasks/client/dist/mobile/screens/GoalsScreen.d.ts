import { type TasksMobileHostBridge } from "../host.js";
/** Props for [`GoalsScreen`]. */
export interface GoalsScreenProps {
    readonly host?: TasksMobileHostBridge;
}
/** Mobile Goals Compass screen powered by `createGoalsAndProjectsEndpoints`: ranked goals, momentum, and drift nudges. */
export declare function GoalsScreen({ host: hostOverride }: GoalsScreenProps): import("react").JSX.Element;
/** Props for [`GoalDetailScreen`]. */
export interface GoalDetailScreenProps {
    readonly goalId: number;
    readonly host?: TasksMobileHostBridge;
}
/** Mobile Goal Detail screen showing linked projects, links, deadline/title editing, and drift snooze. */
export declare function GoalDetailScreen({ goalId, host: hostOverride }: GoalDetailScreenProps): import("react").JSX.Element;
export default GoalsScreen;
