export interface AgentEmblemProps {
    /** The Agent's id (`main` for the person's assistant). */
    id: string;
    /** Its name, for stable role resolution. */
    name: string;
    size?: number;
    /** It is running a live turn now: a thin neutral ring breathes around it (still under reduced motion). */
    active?: boolean;
    /**
     * It sits in an overlapping stack: a 2px cutout in the surface colour keeps each circle crisp against the next. Stacked
     * emblems take no ring of their own, so rings never cross inside the overlap.
     */
    cutout?: boolean;
    className?: string;
}
/** An Agent's compact emblem: its official character icon on a soft tinted disc. */
export declare function AgentEmblem({ id, name, size, active, cutout, className }: AgentEmblemProps): import("react").JSX.Element;
