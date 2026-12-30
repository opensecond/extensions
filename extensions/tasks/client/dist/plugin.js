import { HOST_HTTP_TOKEN, } from "@opensecond/client-kernel";
import { TASKS_PLUGIN_ID, createTasksManifest } from "./manifest.js";
import { createTasksSummaryStore } from "./store.js";
/** Event topics that trigger a Tasks summary refresh. */
export const TASKS_REFRESH_TOPICS = ["tasks_changed", "work_item_updated", "proposal_updated"];
const TASKS_REFRESH_TOPIC_SET = new Set(TASKS_REFRESH_TOPICS);
/** Creates the framework-neutral Tasks extension wired to host adapters and live event refreshes. */
export function createTasksExtension(adapters) {
    const manifest = createTasksManifest(adapters?.manifest);
    const store = adapters?.store ?? createTasksSummaryStore();
    const ownsStore = adapters?.store === undefined;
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
            if (ownsStore) {
                ctx.addDisposable(() => {
                    store.reset();
                });
            }
            if (manifest.capabilities.includes("events")) {
                const sub = ctx.onEvent({ pluginId: TASKS_PLUGIN_ID }, (event) => {
                    if (!TASKS_REFRESH_TOPIC_SET.has(event.topic))
                        return;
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
        },
    };
}
