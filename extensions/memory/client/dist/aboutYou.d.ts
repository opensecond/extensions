import type { Fact, FactsPage, SettingsChange, TrialRule } from "@opensecond/api-types";
/** Icon names assigned to About You fact categories. */
export type FactCategoryIconName = "people" | "briefcase" | "cash" | "options" | "heart" | "home" | "folder" | "document-text";
/** The page's title, as its header and the way to it name it. */
export declare const aboutYouTitle = "What your assistant knows about you";
/** The search field's placeholder. */
export declare const searchPlaceholder = "Search what your assistant knows";
/** What the page says when the server took a keep but the lesson is still on trial: a server older than `trialKeep`. */
export declare const cantKeepEarly = "Your server can't keep lessons early yet; it will decide when the lesson's days are up";
/** A keep the server answered but didn't make: the page says so plainly, not as a failure to save. */
export declare class CantKeepEarly extends Error {
    constructor();
}
/** The line under the page for a change that didn't take: the plain line for a keep the server can't make yet. */
export declare function changeProblem(error: Error): string;
/** The key of Other, for the categories the app doesn't know. */
export declare const otherKey = "other";
export interface FactGroup {
    readonly key: string;
    readonly name: string;
    readonly icon: FactCategoryIconName;
    readonly facts: Fact[];
}
/**
 * The facts that match `query` by category, in the page's order; a category with none is left out. Facts waiting for you
 * to confirm them are listed apart ({@link toConfirm}).
 */
export declare function factGroups(facts: readonly Fact[], query: string): FactGroup[];
export interface CategoryChip {
    /** A category's key; null for All. */
    readonly key: string | null;
    readonly label: string;
    readonly count: number;
}
/** The chips over the list: All, then each category with facts that match `query`, and how many. */
export declare function categoryChips(facts: readonly Fact[], query: string): CategoryChip[];
/** The groups the chosen chip shows: all of them, or its own (all when the search left it empty). */
export declare function groupsShown(groups: readonly FactGroup[], chip: string | null): FactGroup[];
/** The facts kept from someone else's message (or another event) that match `query`: they wait for you to confirm them. */
export declare function toConfirm(facts: readonly Fact[], query: string): Fact[];
/** What forgetting a fact does, as the ask before it says. */
export declare const forgetEverywhere = "Your assistant stops using it, and what was said about it goes from its memory too.";
/** What "To confirm" says about its facts. */
export declare const toConfirmFooter = "Kept from someone else's message. Your assistant doesn't use these until you confirm them.";
/** Why the assistant knows a fact, in a few words with where it was said: null when it doesn't say. */
export declare function whyIKnow(fact: Fact): string | null;
/** A lesson in plain words to you: its own line when the assistant gave one, else the rule as it follows it. */
export declare function lessonText(trial: TrialRule): string;
/** The lessons that match `query`, by what you said and the lesson. */
export declare function trialsShown(trials: readonly TrialRule[], query: string): TrialRule[];
/** The day to decide by: the earliest end of `trials`, as an instant; null when there are none. */
export declare function decideBy(trials: readonly TrialRule[]): string | null;
/** "2 lessons to review", "1 lesson to review". */
export declare function lessonsToReview(count: number): string;
/** Whether lesson `id` is still on trial in `page`: after a keep the server answered, a server that can't keep early. */
export declare function stillOnTrial(page: FactsPage, id: number): boolean;
/** The facts page as it will be once the server took a change: what you fix shows at once. */
export declare function withChange(page: FactsPage, change: SettingsChange): FactsPage;
/** Snapshot exposed by [`LearningFoldStore`]. */
export interface LearningFoldState {
    /** Whether "Learning from you" is open: folded until you open it, and as you left it for the rest of the session. */
    readonly open: boolean;
    readonly toggle: () => void;
}
/** Framework-neutral session store for the "Learning from you" fold state. */
export interface LearningFoldStore {
    getState(): LearningFoldState;
    subscribe(listener: () => void): () => void;
    reset(): void;
}
/** Creates an in-memory session fold store for "Learning from you" (not persisted across launches). */
export declare function createLearningFoldStore(initialOpen?: boolean): LearningFoldStore;
/** "Learning from you"'s fold, kept in memory for the session (not across launches). */
export declare const learningFold: LearningFoldStore;
