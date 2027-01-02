import { JOBQ_BOARD_ROUTE_ID, createJobqManifest } from "./manifest.js";
/** Creates the framework-neutral Job Queue extension wired to host adapters. */
export function createJobqExtension(adapters) {
    const manifest = createJobqManifest(adapters?.manifest);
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
