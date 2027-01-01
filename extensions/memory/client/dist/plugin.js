import { HOST_HTTP_TOKEN, } from "@opensecond/client-kernel";
import { MEMORY_PAGE_ROUTE_ID, MEMORY_PLUGIN_ID, createMemoryManifest } from "./manifest.js";
import { createMemorySummaryStore } from "./store.js";
/** Creates the framework-neutral Memory extension wired to host adapters and live event refreshes. */
export function createMemoryExtension(adapters) {
    const manifest = createMemoryManifest(adapters?.manifest);
    const store = adapters?.store ?? createMemorySummaryStore();
    const resolveHttp = (ctx) => adapters?.getHttp ? adapters.getHttp(ctx) : ctx.getService(HOST_HTTP_TOKEN);
    const onBoot = adapters?.onBoot;
    const onForeground = adapters?.onForeground;
    const onServerChange = adapters?.onServerChange;
    const onSignOut = adapters?.onSignOut;
    const hooks = {
        ...(onBoot ? { onBoot: (ctx) => onBoot(ctx) } : {}),
        ...(onForeground ? { onForeground: (ctx) => onForeground(ctx) } : {}),
        onServerChange(ctx) {
            store.reset();
            return onServerChange?.(ctx);
        },
        onSignOut(ctx) {
            store.reset();
            return onSignOut?.(ctx);
        },
    };
    return {
        manifest,
        hooks,
        setup(ctx) {
            if (manifest.capabilities.includes("events")) {
                const sub = ctx.onEvent({ pluginId: MEMORY_PLUGIN_ID }, () => {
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
        },
    };
}
