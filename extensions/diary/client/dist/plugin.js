import { HOST_HTTP_TOKEN, } from "@opensecond/client-kernel";
import { DIARY_PLUGIN_ID, DIARY_ROUTE_ID, QUICK_NOTE_ROUTE_ID, createDiaryManifest } from "./manifest.js";
import { createDiaryNotesStore } from "./store.js";
/** Creates the framework-neutral Diary extension wired to host adapters and live event refreshes. */
export function createDiaryExtension(adapters) {
    const manifest = createDiaryManifest(adapters?.manifest);
    const store = adapters?.store ?? createDiaryNotesStore();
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
                const sub = ctx.onEvent({ pluginId: DIARY_PLUGIN_ID }, () => {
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
            const routeEntries = [
                [DIARY_ROUTE_ID, adapters?.routeLoaders?.[DIARY_ROUTE_ID]],
                [QUICK_NOTE_ROUTE_ID, adapters?.routeLoaders?.[QUICK_NOTE_ROUTE_ID]],
            ];
            for (const [routeId, loader] of routeEntries) {
                if (loader && manifest.routes?.some((route) => route.routeId === routeId)) {
                    ctx.addDisposable(ctx.registerRoute(routeId, loader));
                }
            }
        },
    };
}
