import { HOST_HTTP_TOKEN, } from "@opensecond/client-kernel";
import { BROWSER_PAGE_ROUTE_ID, BROWSER_PLUGIN_ID, BROWSER_ROUTE_ID, createBrowserManifest } from "./manifest.js";
import { extractBrowserEventDevice } from "./model.js";
import { createBrowserSessionStore } from "./store.js";
/** Creates the framework-neutral Browser extension wired to host adapters and live event refreshes. */
export function createBrowserExtension(adapters) {
    const manifest = createBrowserManifest(adapters?.manifest);
    const store = adapters?.store ?? createBrowserSessionStore();
    const ownsStore = adapters?.store === undefined;
    const resolveHttp = (ctx) => adapters?.getHttp ? adapters.getHttp(ctx) : ctx.getService(HOST_HTTP_TOKEN);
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
            if (manifest.capabilities.includes("events")) {
                const sub = ctx.onEvent({ pluginId: BROWSER_PLUGIN_ID }, (event) => {
                    const http = resolveHttp(ctx);
                    if (!http)
                        return;
                    const eventDevice = extractBrowserEventDevice(event);
                    if (eventDevice !== undefined) {
                        store.refresh(eventDevice, http).catch(() => undefined);
                        return;
                    }
                    if (store.getLoadedDevices().length > 0) {
                        store.refreshAllLoaded(http).catch(() => undefined);
                        return;
                    }
                    const defaultDevice = adapters?.getDevice?.(ctx)?.trim();
                    if (defaultDevice) {
                        store.refresh(defaultDevice, http).catch(() => undefined);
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
                const loader = adapters?.routeLoaders?.[route.routeId] ?? adapters?.routeLoader;
                if (loader) {
                    ctx.addDisposable(ctx.registerRoute(route.routeId, loader));
                }
            }
        },
    };
}
