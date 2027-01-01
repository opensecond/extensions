import { CALENDAR_PAGE_ROUTE_ID, CALENDAR_ROUTE_ID, createCalendarManifest } from "./manifest.js";
import { createCalendarStore } from "./store.js";
/** Creates the framework-neutral Calendar extension wired to host adapters. */
export function createCalendarExtension(adapters) {
    const manifest = createCalendarManifest(adapters?.manifest);
    const store = adapters?.store ?? createCalendarStore();
    const ownsStore = adapters?.store === undefined;
    const onBoot = adapters?.onBoot;
    const onForeground = adapters?.onForeground;
    const onBackground = adapters?.onBackground;
    const onNetworkChange = adapters?.onNetworkChange;
    const onServerChange = adapters?.onServerChange;
    const onSignOut = adapters?.onSignOut;
    const hooks = {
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
