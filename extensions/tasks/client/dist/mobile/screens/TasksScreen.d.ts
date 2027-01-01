import type { Day, Issue } from "@opensecond/api-types";
import { type TasksMobileHostBridge } from "../host.js";
/** The four personal task segments on Mobile. */
export type PersonalView = "today" | "upcoming" | "anytime" | "done";
/** Segmented control options for personal task views. */
export declare const PERSONAL_VIEWS: readonly {
    readonly value: PersonalView;
    readonly label: string;
}[];
/** Quick-add effort sizes for personal tasks. */
export declare const EFFORTS: readonly ["S", "M", "L"];
/** Union of effort sizes. */
export type Effort = (typeof EFFORTS)[number];
/** Day bucket in the Upcoming segment. */
export interface UpcomingDay {
    readonly day: Day;
    readonly label: string;
    readonly tasks: readonly Issue[];
}
/** Partitioned personal tasks across Today, Upcoming, and Anytime. */
export interface PersonalLists {
    readonly today: readonly Issue[];
    readonly upcoming: readonly UpcomingDay[];
    readonly anytime: readonly Issue[];
}
/** Compact deadline pill metadata for a personal task row. */
export interface DeadlinePill {
    readonly label: string;
    readonly tone: "warm" | "quiet";
}
/** Returns `true` when `task` is owned personally by the human owner. */
export declare function isPersonalTask(task: Pick<Issue, "owner">): boolean;
/** Resolves the effective calendar day of a personal task (`deadline`, else `due`, else `decideBy`). */
export declare function dayOfTask(task: Pick<Issue, "deadline" | "due" | "decideBy">): Day | null;
/** Formats a date `days` offset from `now` as `YYYY-MM-DD` in local time. */
export declare function dayAfter(days: number, now?: Date): Day;
/** Formats today as `YYYY-MM-DD` in local time. */
export declare function todayDay(now?: Date): Day;
/** Filters top-level open personal tasks, excluding optimistically dismissed ids in `gone`. */
export declare function openPersonalTasks(issues: readonly Issue[] | null | undefined, gone?: ReadonlySet<number>): Issue[];
/** Partitions open personal tasks into Today, Upcoming (grouped by day), and Anytime. */
export declare function personalLists(open: readonly Issue[], now?: Date): PersonalLists;
/** Filters finished personal tasks, newest first. */
export declare function donePersonalTasks(tasks: readonly Issue[] | null | undefined): Issue[];
/** Computes a compact deadline badge (`Today`, `2d late`, `Tomorrow`, `Fri`, `12 Jan`), or `null`. */
export declare function deadlinePill(task: Pick<Issue, "status" | "deadline" | "due" | "decideBy" | "today">, now?: Date): DeadlinePill | null;
/** Normalizes a task's effort badge to `S`, `M`, or `L` (`XL` maps to `L`). */
export declare function effortOf(task: Pick<Issue, "size">): Effort | null;
/** Props for [`TasksScreen`]. */
export interface TasksScreenProps {
    readonly host?: TasksMobileHostBridge;
    readonly initialView?: PersonalView;
}
/**
 * Full Mobile Tasks list screen: Quick Add bar, Saved Views chips, Today / Upcoming / Anytime / Done segments,
 * search, tap-to-detail navigation, and complete / snooze / reschedule / archive actions.
 */
export declare function TasksScreen({ host: hostOverride, initialView }: TasksScreenProps): import("react").JSX.Element;
export default TasksScreen;
