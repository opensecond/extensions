import { PROACTIVE_PAGE_ROUTE_ID, createProactiveManifest } from "./manifest.js";
/** Creates the framework-neutral Proactive extension wired to host adapters. */
export function createProactiveExtension(adapters) {
    const manifest = createProactiveManifest(adapters?.manifest);
    const hooks = {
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
