import { HOST_HTTP_TOKEN, } from "@opensecond/client-kernel";
import { FOCUS_PLUGIN_ID, FOCUS_ROUTE_ID, FOCUS_WORK_STRIP_CONTRIBUTION_POINT, createFocusManifest } from "./manifest.js";
import { extractEventRoomId } from "./model.js";
import { createFocusRoomStore } from "./store.js";
/** Contribution identifier used when registering the Focus room store on `work_strip.room_focus`. */
export const FOCUS_ROOM_STORE_CONTRIBUTION_ID = "room-focus-store";
/** Instantiates the framework-neutral Focus [`ClientPlugin`] ready for registration on a [`ClientKernel`]. */
export function createFocusExtension(adapters = {}) {
    const manifest = createFocusManifest(adapters.manifest);
    let activeStore;
    let ownsStore = false;
    const hooks = {
        ...(adapters.onForeground ? { onForeground: (ctx) => adapters.onForeground?.(ctx) } : {}),
        async onServerChange(ctx) {
            activeStore?.reset();
            await adapters.onServerChange?.(ctx);
        },
        async onSignOut(ctx) {
            activeStore?.reset();
            await adapters.onSignOut?.(ctx);
        },
    };
    return {
        manifest,
        hooks,
        setup(ctx) {
            const getHttp = adapters.getHttp ?? ((context) => context.getService(HOST_HTTP_TOKEN));
            const store = adapters.store ?? createFocusRoomStore(() => getHttp(ctx), adapters.preview ? { preview: adapters.preview } : undefined);
            activeStore = store;
            ownsStore = adapters.store === undefined;
            ctx.addDisposable(() => {
                if (ownsStore) {
                    store.reset();
                }
                activeStore = undefined;
                ownsStore = false;
            });
            ctx.addDisposable(ctx.registerContribution(FOCUS_WORK_STRIP_CONTRIBUTION_POINT, FOCUS_ROOM_STORE_CONTRIBUTION_ID, store, 100));
            if (manifest.capabilities.includes("events")) {
                ctx.addDisposable(ctx.onEvent({ pluginId: FOCUS_PLUGIN_ID }, (event) => {
                    const roomId = extractEventRoomId(event);
                    if (roomId !== undefined) {
                        store.refreshRoom(roomId).catch(() => undefined);
                        return;
                    }
                    if (store.refreshAllLoaded) {
                        store.refreshAllLoaded().catch(() => undefined);
                        return;
                    }
                    if (store.getLoadedRoomIds) {
                        for (const loadedRoomId of store.getLoadedRoomIds()) {
                            store.refreshRoom(loadedRoomId).catch(() => undefined);
                        }
                    }
                }));
            }
            for (const slot of adapters.slots ?? []) {
                ctx.registerSlot(slot.slotId, slot.loader);
                ctx.addDisposable(() => {
                    ctx.unregisterSlot(slot.slotId);
                });
            }
            if (adapters.routeLoader && manifest.routes?.some((route) => route.routeId === FOCUS_ROUTE_ID)) {
                ctx.addDisposable(ctx.registerRoute(FOCUS_ROUTE_ID, adapters.routeLoader));
            }
            for (const command of adapters.commands ?? []) {
                ctx.addDisposable(ctx.registerCommand(command.id, command.handler));
            }
        },
        dispose() {
            activeStore = undefined;
            ownsStore = false;
        },
    };
}
