import type { AgentBrainView, AgentInfoResponse, ProviderInstance } from "@opensecond/api-types";
import { type DialProvider, type SpaceAccountView } from "./modelPickerDial.js";
import { type AgentsMobileHost, type AgentsMobileUiKit } from "./types.js";
export interface AgentThinkingContentProps {
    readonly agentId: string;
    readonly agentName: string;
    readonly provider: DialProvider;
    readonly stop: 0 | 1 | 2 | 3 | 4;
    readonly goDeeperInThreads: boolean;
    readonly monthlyLimitLabel: string;
    readonly instances: readonly ProviderInstance[];
    readonly accountView: SpaceAccountView;
    readonly missingProviders?: Readonly<Partial<Record<Exclude<DialProvider, "auto">, boolean>>>;
    readonly busy?: boolean;
    readonly onBack: () => void;
    readonly onChangeStop: (stop: 0 | 1 | 2 | 3 | 4) => void;
    readonly onSelectProvider: (provider: DialProvider) => void;
    readonly onToggleGoDeeper: (value: boolean) => void;
    readonly onOpenAccountSheet: () => void;
    readonly onOpenMonthlyLimit: () => void;
    readonly onUseAutoForNow: () => void;
    readonly onSignIn: () => void;
    readonly ui?: AgentsMobileUiKit;
    readonly host?: AgentsMobileHost;
}
/**
 * Pure presentation of Model Picker Option C ("One dial") with full Evening Dark & Morning Light parity.
 */
export declare function AgentThinkingContent({ agentId, agentName, provider, stop, goDeeperInThreads, monthlyLimitLabel, instances, accountView, missingProviders, busy, onBack, onChangeStop, onSelectProvider, onToggleGoDeeper, onOpenAccountSheet, onOpenMonthlyLimit, onUseAutoForNow, onSignIn, ui: uiOverride, host: hostOverride, }: AgentThinkingContentProps): import("react").JSX.Element;
export interface AgentThinkingScreenProps {
    readonly id: string;
    readonly name?: string;
    readonly room?: number;
    readonly initialInfo?: AgentInfoResponse | null;
    readonly initialBrain?: AgentBrainView | null;
    readonly host?: AgentsMobileHost;
}
/** Connected Model Picker Option C screen backed by `AgentsMobileHost`. */
export declare function AgentThinkingScreen({ id, name: routeName, initialInfo, initialBrain, host: hostOverride, }: AgentThinkingScreenProps): import("react").JSX.Element;
