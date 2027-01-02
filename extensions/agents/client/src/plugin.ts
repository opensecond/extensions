import {
  HOST_HTTP_TOKEN,
  validateClientManifest,
  type ClientPlugin,
  type ClientPluginContext,
  type ClientPluginHooks,
  type ClientPluginManifest,
} from "@opensecond/client-kernel";
import type { AgentsHttpClient } from "./api.js";
import { AGENTS_MOBILE_ROUTE_IDS, AGENTS_PLUGIN_ID, TEAMMATES_PAGE_ROUTE_ID, createAgentsDesktopManifest } from "./manifest.js";
import { createAgentsStore, type AgentsStore } from "./store.js";

/** Well-known contribution point for plugins supplying mentionable items and chips to a message composer. */
export const CONTRIBUTION_POINT_COMPOSER_MENTION_PROVIDERS = "composerMentionProviders" as const;

/** Well-known contribution point for plugins rendering contextual actions, badges, or controls inside a room header. */
export const CONTRIBUTION_POINT_ROOM_HEADER_EXTENSIONS = "roomHeaderExtensions" as const;

/** Well-known contribution point for plugins contributing panels to a room inspector or detail drawer. */
export const CONTRIBUTION_POINT_ROOM_INSPECTOR_PANELS = "roomInspectorPanels" as const;

/** Well-known contribution point for plugins decorating teammate or room avatars with status rings, badges, or popovers. */
export const CONTRIBUTION_POINT_AVATAR_DECORATORS = "avatarDecorators" as const;

/** Well-known contribution point for plugins attaching inline footers or event rows to chat messages. */
export const CONTRIBUTION_POINT_MESSAGE_DECORATORS = "messageDecorators" as const;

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
export const AGENTS_REFRESH_TOPICS = [
  "agents_changed",
  "agent_created",
  "agent_updated",
  "agent_deleted",
  "approvers_changed",
  "trusted_requesters_changed",
] as const;

const AGENTS_REFRESH_TOPIC_SET: ReadonlySet<string> = new Set(AGENTS_REFRESH_TOPICS);

/** Lazy UI slot loader contributed by a host shell to the Agents extension. */
export interface AgentsExtensionSlotRegistration<TComponent = unknown> {
  readonly slotId: string;
  readonly loader: () => Promise<{ default: TComponent }>;
}

/** Optional lazy route loaders contributed by a host shell to the Agents extension. */
export interface AgentsExtensionRouteLoaders<TRoute = unknown> {
  readonly [TEAMMATES_PAGE_ROUTE_ID]?: () => Promise<{ default: TRoute }>;
  readonly [AGENTS_MOBILE_ROUTE_IDS.agents]?: () => Promise<{ default: TRoute }>;
  readonly [AGENTS_MOBILE_ROUTE_IDS.agentDetail]?: () => Promise<{ default: TRoute }>;
  readonly [AGENTS_MOBILE_ROUTE_IDS.agentInfo]?: () => Promise<{ default: TRoute }>;
  readonly [AGENTS_MOBILE_ROUTE_IDS.agentThinking]?: () => Promise<{ default: TRoute }>;
  readonly [AGENTS_MOBILE_ROUTE_IDS.importTeammate]?: () => Promise<{ default: TRoute }>;
  readonly [routeId: string]: (() => Promise<{ default: TRoute }>) | undefined;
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

function registerContributions<T extends { readonly id: string; readonly priority?: number }>(
  ctx: ClientPluginContext,
  point: string,
  items: readonly T[] | undefined,
): void {
  if (!items) return;
  for (const item of items) {
    ctx.addDisposable(ctx.registerContribution(point, item.id, item, item.priority));
  }
}

/**
 * Creates the framework-neutral Agents [`ClientPlugin`] bound to `manifest` and host `adapters`.
 * Registers all routes declared in `manifest.routes` via `adapters.routeLoaders`, UI slots via
 * `adapters.slots`, live event refreshes when `"events"` is declared, and optional contribution points
 * (`composerMentionProviders`, `roomHeaderExtensions`, `roomInspectorPanels`, `avatarDecorators`,
 * `messageDecorators`).
 */
export function createAgentsExtension<TSlot = unknown, TRoute = unknown, TContext = unknown, TOutput = unknown>(
  manifest: ClientPluginManifest = createAgentsDesktopManifest(),
  adapters?: AgentsExtensionAdapters<TSlot, TRoute, TContext, TOutput>,
): ClientPlugin {
  validateClientManifest(manifest);
  const store = adapters?.store ?? createAgentsStore();
  const ownsStore = adapters?.store === undefined;
  const resolveHttp = (ctx: ClientPluginContext): AgentsHttpClient | undefined =>
    adapters?.getHttp ? adapters.getHttp(ctx) : ctx.getService(HOST_HTTP_TOKEN);

  const onBoot = adapters?.onBoot;
  const onForeground = adapters?.onForeground;
  const onBackground = adapters?.onBackground;
  const onNetworkChange = adapters?.onNetworkChange;
  const onServerChange = adapters?.onServerChange;
  const onSignOut = adapters?.onSignOut;

  const hooks: ClientPluginHooks = {
    ...(onBoot ? { onBoot: (ctx, event) => onBoot(ctx, event) } : {}),
    ...(onForeground ? { onForeground: (ctx) => onForeground(ctx) } : {}),
    ...(onBackground ? { onBackground: (ctx) => onBackground(ctx) } : {}),
    ...(onNetworkChange ? { onNetworkChange: (ctx, event) => onNetworkChange(ctx, event) } : {}),
    onServerChange(ctx, event) {
      store.reset();
      return onServerChange?.(ctx, event);
    },
    onSignOut(ctx, event) {
      store.reset();
      return onSignOut?.(ctx, event);
    },
  };

  return {
    manifest,
    hooks,
    setup(ctx) {
      if (ownsStore) {
        ctx.addDisposable(() => {
          store.reset();
        });
      }

      if (manifest.capabilities.includes("events")) {
        const sub = ctx.onEvent({ pluginId: AGENTS_PLUGIN_ID }, (event) => {
          if (!AGENTS_REFRESH_TOPIC_SET.has(event.topic) && !event.topic.startsWith("agents.")) return;
          const http = resolveHttp(ctx);
          if (http) {
            store.refresh(http).catch(() => undefined);
          }
        });
        ctx.addDisposable(sub);
      }

      for (const slot of adapters?.slots ?? []) {
        ctx.registerSlot(slot.slotId, slot.loader);
        ctx.addDisposable(() => {
          ctx.unregisterSlot(slot.slotId);
        });
      }

      for (const route of manifest.routes ?? []) {
        const routeLoader = adapters?.routeLoaders?.[route.routeId];
        if (routeLoader) {
          ctx.addDisposable(ctx.registerRoute(route.routeId, routeLoader));
        }
      }

      registerContributions(ctx, CONTRIBUTION_POINT_COMPOSER_MENTION_PROVIDERS, adapters?.composerMentionProviders);
      registerContributions(ctx, CONTRIBUTION_POINT_ROOM_HEADER_EXTENSIONS, adapters?.roomHeaderExtensions);
      registerContributions(ctx, CONTRIBUTION_POINT_ROOM_INSPECTOR_PANELS, adapters?.roomInspectorPanels);
      registerContributions(ctx, CONTRIBUTION_POINT_AVATAR_DECORATORS, adapters?.avatarDecorators);
      registerContributions(ctx, CONTRIBUTION_POINT_MESSAGE_DECORATORS, adapters?.messageDecorators);
    },
  };
}
