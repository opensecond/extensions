import { type ClientPlugin, type ClientPluginContext, type ClientPluginHooks, type ClientPluginManifest } from "@opensecond/client-kernel";
import type { AgentsHttpClient } from "./api.js";
import { AGENTS_MOBILE_ROUTE_IDS, TEAMMATES_PAGE_ROUTE_ID } from "./manifest.js";
import { type AgentsStore } from "./store.js";
/** Well-known contribution point for plugins supplying mentionable items and chips to a message composer. */
export declare const CONTRIBUTION_POINT_COMPOSER_MENTION_PROVIDERS: "composerMentionProviders";
/** Well-known contribution point for plugins rendering contextual actions, badges, or controls inside a room header. */
export declare const CONTRIBUTION_POINT_ROOM_HEADER_EXTENSIONS: "roomHeaderExtensions";
/** Well-known contribution point for plugins contributing panels to a room inspector or detail drawer. */
export declare const CONTRIBUTION_POINT_ROOM_INSPECTOR_PANELS: "roomInspectorPanels";
/** Well-known contribution point for plugins decorating teammate or room avatars with status rings, badges, or popovers. */
export declare const CONTRIBUTION_POINT_AVATAR_DECORATORS: "avatarDecorators";
/** Well-known contribution point for plugins attaching inline footers or event rows to chat messages. */
export declare const CONTRIBUTION_POINT_MESSAGE_DECORATORS: "messageDecorators";
/** Semantic tone for an avatar decorator status indicator. */
export type AvatarDecoratorTone = "neutral" | "accent" | "success" | "warn" | "danger";
/** Lightweight status summary emitted by an avatar decorator for rings and count pills. */
export interface AvatarDecoratorBadge {
    readonly count?: number;
    readonly label?: string;
    readonly tone?: AvatarDecoratorTone;
    readonly active?: boolean;
}
/** Domain-neutral contribution decorating a teammate or room row avatar with status rings, counters, and popovers. */
export interface AvatarDecoratorContribution<TContext = unknown, TOutput = unknown> {
    readonly id: string;
    readonly priority?: number;
    matches(context: TContext): boolean;
    getBadge?(context: TContext): AvatarDecoratorBadge | null;
    renderRing?(context: TContext): TOutput;
    renderPopover?(context: TContext): TOutput;
}
/** Domain-neutral contribution rendering inline message footers or compact event rows alongside the message stream. */
export interface MessageDecoratorContribution<TContext = unknown, TOutput = unknown> {
    readonly id: string;
    readonly priority?: number;
    matches(context: TContext): boolean;
    renderFooter?(context: TContext): TOutput;
    renderRow?(context: TContext): TOutput;
}
/** Domain-neutral mentionable item returned by a composer mention provider. */
export interface ComposerMentionItem {
    readonly id: string;
    readonly label: string;
    readonly handle: string;
    readonly subtitle?: string;
    readonly badge?: string;
    readonly meta?: Readonly<Record<string, unknown>>;
}
/** Domain-neutral contribution supplying mention candidates, chips, and quick-create affordances for a message composer. */
export interface ComposerMentionProviderContribution<TContext = unknown, TOutput = unknown> {
    readonly id: string;
    readonly trigger?: string;
    readonly priority?: number;
    matches(context: TContext): boolean;
    getItems(context: TContext, query: string): readonly ComposerMentionItem[];
    renderChip?(item: ComposerMentionItem, context: TContext): TOutput;
    renderQuickCreate?(context: TContext, query: string): TOutput;
}
/** Domain-neutral contribution rendering extra controls, badges, or metadata inside a room header. */
export interface RoomHeaderExtensionContribution<TContext = unknown, TOutput = unknown> {
    readonly id: string;
    readonly priority?: number;
    matches(context: TContext): boolean;
    render(context: TContext): TOutput;
}
/** Domain-neutral contribution registering a panel inside a room inspector or detail drawer. */
export interface RoomInspectorPanelContribution<TContext = unknown, TOutput = unknown> {
    readonly id: string;
    readonly title: string;
    readonly priority?: number;
    matches(context: TContext): boolean;
    render(context: TContext): TOutput;
}
/** Event topics that trigger an Agents roster store refresh. */
export declare const AGENTS_REFRESH_TOPICS: readonly ["agents_changed", "agent_created", "agent_updated", "agent_deleted", "approvers_changed", "trusted_requesters_changed"];
/** Lazy UI slot loader contributed by a host shell to the Agents extension. */
export interface AgentsExtensionSlotRegistration<TComponent = unknown> {
    readonly slotId: string;
    readonly loader: () => Promise<{
        default: TComponent;
    }>;
}
/** Optional lazy route loaders contributed by a host shell to the Agents extension. */
export interface AgentsExtensionRouteLoaders<TRoute = unknown> {
    readonly [TEAMMATES_PAGE_ROUTE_ID]?: () => Promise<{
        default: TRoute;
    }>;
    readonly [AGENTS_MOBILE_ROUTE_IDS.agents]?: () => Promise<{
        default: TRoute;
    }>;
    readonly [AGENTS_MOBILE_ROUTE_IDS.agentDetail]?: () => Promise<{
        default: TRoute;
    }>;
    readonly [AGENTS_MOBILE_ROUTE_IDS.agentInfo]?: () => Promise<{
        default: TRoute;
    }>;
    readonly [AGENTS_MOBILE_ROUTE_IDS.agentThinking]?: () => Promise<{
        default: TRoute;
    }>;
    readonly [AGENTS_MOBILE_ROUTE_IDS.importTeammate]?: () => Promise<{
        default: TRoute;
    }>;
    readonly [routeId: string]: (() => Promise<{
        default: TRoute;
    }>) | undefined;
}
/** Platform-specific adapters and contribution points injected when constructing the Agents [`ClientPlugin`]. */
export interface AgentsExtensionAdapters<TSlot = unknown, TRoute = unknown, TContext = unknown, TOutput = unknown> {
    readonly store?: AgentsStore;
    readonly getHttp?: (ctx: ClientPluginContext) => AgentsHttpClient | undefined;
    readonly slots?: readonly AgentsExtensionSlotRegistration<TSlot>[];
    readonly routeLoaders?: AgentsExtensionRouteLoaders<TRoute>;
    readonly composerMentionProviders?: readonly ComposerMentionProviderContribution<TContext, TOutput>[];
    readonly roomHeaderExtensions?: readonly RoomHeaderExtensionContribution<TContext, TOutput>[];
    readonly roomInspectorPanels?: readonly RoomInspectorPanelContribution<TContext, TOutput>[];
    readonly avatarDecorators?: readonly AvatarDecoratorContribution<TContext, TOutput>[];
    readonly messageDecorators?: readonly MessageDecoratorContribution<TContext, TOutput>[];
    readonly onBoot?: ClientPluginHooks["onBoot"];
    readonly onForeground?: ClientPluginHooks["onForeground"];
    readonly onBackground?: ClientPluginHooks["onBackground"];
    readonly onNetworkChange?: ClientPluginHooks["onNetworkChange"];
    readonly onServerChange?: ClientPluginHooks["onServerChange"];
    readonly onSignOut?: ClientPluginHooks["onSignOut"];
}
/**
 * Creates the framework-neutral Agents [`ClientPlugin`] bound to `manifest` and host `adapters`.
 * Registers all routes declared in `manifest.routes` via `adapters.routeLoaders`, UI slots via
 * `adapters.slots`, live event refreshes when `"events"` is declared, and optional contribution points
 * (`composerMentionProviders`, `roomHeaderExtensions`, `roomInspectorPanels`, `avatarDecorators`,
 * `messageDecorators`).
 */
export declare function createAgentsExtension<TSlot = unknown, TRoute = unknown, TContext = unknown, TOutput = unknown>(manifest?: ClientPluginManifest, adapters?: AgentsExtensionAdapters<TSlot, TRoute, TContext, TOutput>): ClientPlugin;
