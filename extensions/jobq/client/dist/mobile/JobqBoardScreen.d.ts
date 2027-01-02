import type { HostHttpClient } from "@opensecond/client-kernel";
import type { JobqMobileUiKit } from "./types.js";
/** Props injected by the Mobile shell into the Job Queue screen. */
export interface JobqBoardScreenProps {
    readonly http: HostHttpClient;
    readonly ui: JobqMobileUiKit;
}
/** Platform-neutral Mobile Job Queue screen rendered through injected native UI primitives. */
export declare function JobqBoardScreen({ http, ui }: JobqBoardScreenProps): import("react").JSX.Element;
