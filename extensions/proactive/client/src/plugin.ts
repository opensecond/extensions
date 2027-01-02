import type { ClientPlugin, ClientPluginHooks, ClientPluginManifest } from "@opensecond/client-kernel";
import { PROACTIVE_PAGE_ROUTE_ID, createProactiveManifest } from "./manifest.js";

/** Lazy UI slot loader contributed by a host shell. */
export interface ProactiveExtensionSlotRegistration<TComponent = unknown> {
  readonly slotId: string;
  readonly loader: () => Promise<{ default: TComponent }>;
}

/** Optional lazy route loaders contributed by a host shell. */
export interface ProactiveExtensionRouteLoaders<TRoute = unknown> {
  readonly [PROACTIVE_PAGE_ROUTE_ID]?: () => Promise<{ default: TRoute }>;
  readonly [routeId: string]: (() => Promise<{ default: TRoute }>) | undefined;
}

/** Platform-specific adapters injected when constructing the Proactive [`ClientPlugin`]. */
export interface ProactiveExtensionAdapters<TSlot = unknown, TRoute = unknown> {
  readonly manifest?: Partial<ClientPluginManifest>;
  readonly slots?: readonly ProactiveExtensionSlotRegistration<TSlot>[];
  readonly routeLoaders?: ProactiveExtensionRouteLoaders<TRoute>;
  readonly onBoot?: ClientPluginHooks["onBoot"];
  readonly onForeground?: ClientPluginHooks["onForeground"];
  readonly onBackground?: ClientPluginHooks["onBackground"];
  readonly onNetworkChange?: ClientPluginHooks["onNetworkChange"];
  readonly onServerChange?: ClientPluginHooks["onServerChange"];
  readonly onSignOut?: ClientPluginHooks["onSignOut"];
}

/** Creates the framework-neutral Proactive extension wired to host adapters. */
export function createProactiveExtension<TSlot = unknown, TRoute = unknown>(
  adapters?: ProactiveExtensionAdapters<TSlot, TRoute>,
): ClientPlugin {
  const manifest = createProactiveManifest(adapters?.manifest);
  const hooks: ClientPluginHooks = {
    ...(adapters?.onBoot ? { onBoot: (ctx, event) => adapters.onBoot?.(ctx, event) } : {}),
    ...(adapters?.onForeground ? { onForeground: (ctx) => adapters.onForeground?.(ctx) } : {}),
    ...(adapters?.onBackground ? { onBackground: (ctx) => adapters.onBackground?.(ctx) } : {}),
    ...(adapters?.onNetworkChange ? { onNetworkChange: (ctx, event) => adapters.onNetworkChange?.(ctx, event) } : {}),
    ...(adapters?.onServerChange ? { onServerChange: (ctx, event) => adapters.onServerChange?.(ctx, event) } : {}),
    ...(adapters?.onSignOut ? { onSignOut: (ctx, event) => adapters.onSignOut?.(ctx, event) } : {}),
  };

  return {
    manifest,
    hooks,
    setup(ctx) {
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
    },
  };
}
