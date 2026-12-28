/** Formats today's step count against its target, matching Desktop's Health sidebar row. */
export function formatHealthStepsLabel(today) {
    if (today.steps === null || today.steps === undefined) {
        return "No steps synced today";
    }
    return `${Math.round(today.steps)} / ${Math.round(today.stepsTarget)} steps`;
}
/** Formats today's exercise minutes and open walk task count, matching Desktop's Health sidebar row. */
export function formatHealthExerciseLabel(today) {
    const openWalks = today.openWalkTasks;
    if (today.exerciseMin === null || today.exerciseMin === undefined) {
        return `${openWalks} open walk task${openWalks === 1 ? "" : "s"}`;
    }
    return `${Math.round(today.exerciseMin)}m exercise · ${openWalks} open walk${openWalks === 1 ? "" : "s"}`;
}
/** Returns `true` when today has synced steps or at least one open walk task. */
export function hasTodayHealthActivity(today) {
    return (today.steps !== null && today.steps !== undefined) || today.openWalkTasks > 0;
}
