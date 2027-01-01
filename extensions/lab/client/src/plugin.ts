import type { ClientPlugin, ClientPluginHooks, ClientPluginManifest } from "@opensecond/client-kernel";
import { LAB_PAGE_ROUTE_ID, createLabManifest } from "./manifest.js";

/** Lazy UI slot loader contributed by a host shell to the Lab extension. */
export interface LabExtensionSlotRegistration<TComponent = unknown> {
  readonly slotId: string;
  readonly loader: () => Promise<{ default: TComponent }>;
}

/** Optional lazy route loaders contributed by a host shell to the Lab extension. */
export interface LabExtensionRouteLoaders<TRoute = unknown> {
  readonly [LAB_PAGE_ROUTE_ID]?: () => Promise<{ default: TRoute }>;
  readonly [routeId: string]: (() => Promise<{ default: TRoute }>) | undefined;
}

/** Platform-specific adapters injected when constructing the Lab [`ClientPlugin`]. */
export interface LabExtensionAdapters<TSlot = unknown, TRoute = unknown> {
  readonly manifest?: Partial<ClientPluginManifest>;
  readonly slots?: readonly LabExtensionSlotRegistration<TSlot>[];
  readonly routeLoaders?: LabExtensionRouteLoaders<TRoute>;
  readonly onBoot?: ClientPluginHooks["onBoot"];
  readonly onForeground?: ClientPluginHooks["onForeground"];
  readonly onBackground?: ClientPluginHooks["onBackground"];
  readonly onNetworkChange?: ClientPluginHooks["onNetworkChange"];
  readonly onServerChange?: ClientPluginHooks["onServerChange"];
  readonly onSignOut?: ClientPluginHooks["onSignOut"];
}

/** Creates the framework-neutral Lab extension wired to host adapters. */
export function createLabExtension<TSlot = unknown, TRoute = unknown>(adapters?: LabExtensionAdapters<TSlot, TRoute>): ClientPlugin {
  const manifest = createLabManifest(adapters?.manifest);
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
    ...(onServerChange ? { onServerChange: (ctx, event) => onServerChange(ctx, event) } : {}),
    ...(onSignOut ? { onSignOut: (ctx, event) => onSignOut(ctx, event) } : {}),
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
