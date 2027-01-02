import type { AgentsMobileHost } from "./types.js";
export interface AgentsScreenProps {
    readonly host?: AgentsMobileHost;
}
/** Space-native Teammates screen opened from Settings or navigation routes. */
export declare function AgentsScreen({ host }: AgentsScreenProps): import("react").JSX.Element;
