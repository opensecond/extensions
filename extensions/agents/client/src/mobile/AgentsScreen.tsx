import { SpaceTeammatesView } from "./SpaceTeammatesView.js";
import type { AgentsMobileHost } from "./types.js";

export interface AgentsScreenProps {
  readonly host?: AgentsMobileHost;
}

/** Space-native Teammates screen opened from Settings or navigation routes. */
export function AgentsScreen({ host }: AgentsScreenProps) {
  return <SpaceTeammatesView host={host} />;
}
