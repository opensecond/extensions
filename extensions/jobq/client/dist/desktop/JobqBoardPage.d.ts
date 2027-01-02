import type { HostHttpClient } from "@opensecond/client-kernel";
/** Props injected by the Desktop host shell into the Job Queue board page. */
export interface JobqBoardPageProps {
    readonly http: HostHttpClient;
    readonly pollIntervalMs?: number;
}
/** Live single-page Distributed Job Queue dashboard for Desktop. */
export declare function JobqBoardPage({ http, pollIntervalMs }: JobqBoardPageProps): import("react").JSX.Element;
