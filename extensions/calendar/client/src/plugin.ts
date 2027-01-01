import type { ClientPlugin, ClientPluginHooks, ClientPluginManifest } from "@opensecond/client-kernel";
import { CALENDAR_PAGE_ROUTE_ID, CALENDAR_ROUTE_ID, createCalendarManifest } from "./manifest.js";
import { createCalendarStore, type CalendarStore } from "./store.js";

/** Lazy UI slot loader contributed by a host shell to the Calendar extension. */
export interface CalendarExtensionSlotRegistration<TComponent = unknown> {
  readonly slotId: string;
  readonly loader: () => Promise<{ default: TComponent }>;
}

/** Optional lazy route loaders contributed by a host shell to the Calendar extension. */
export interface CalendarExtensionRouteLoaders<TRoute = unknown> {
  readonly [CALENDAR_ROUTE_ID]?: () => Promise<{ default: TRoute }>;
  readonly [CALENDAR_PAGE_ROUTE_ID]?: () => Promise<{ default: TRoute }>;
  readonly [routeId: string]: (() => Promise<{ default: TRoute }>) | undefined;
}

/** Platform-specific adapters injected when constructing the Calendar [`ClientPlugin`]. */
export interface CalendarExtensionAdapters<TSlot = unknown, TRoute = unknown> {
  readonly manifest?: Partial<ClientPluginManifest>;
  readonly store?: CalendarStore;
  readonly slots?: readonly CalendarExtensionSlotRegistration<TSlot>[];
  readonly routeLoaders?: CalendarExtensionRouteLoaders<TRoute>;
  readonly onBoot?: ClientPluginHooks["onBoot"];
  readonly onForeground?: ClientPluginHooks["onForeground"];
  readonly onBackground?: ClientPluginHooks["onBackground"];
  readonly onNetworkChange?: ClientPluginHooks["onNetworkChange"];
  readonly onServerChange?: ClientPluginHooks["onServerChange"];
  readonly onSignOut?: ClientPluginHooks["onSignOut"];
}

/** Creates the framework-neutral Calendar extension wired to host adapters. */
export function createCalendarExtension<TSlot = unknown, TRoute = unknown>(
  adapters?: CalendarExtensionAdapters<TSlot, TRoute>,
): ClientPlugin {
  const manifest = createCalendarManifest(adapters?.manifest);
  const store = adapters?.store ?? createCalendarStore();
  const ownsStore = adapters?.store === undefined;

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
