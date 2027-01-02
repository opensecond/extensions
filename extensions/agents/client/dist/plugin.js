import { HOST_HTTP_TOKEN, validateClientManifest, } from "@opensecond/client-kernel";
import { AGENTS_MOBILE_ROUTE_IDS, AGENTS_PLUGIN_ID, TEAMMATES_PAGE_ROUTE_ID, createAgentsDesktopManifest } from "./manifest.js";
import { createAgentsStore } from "./store.js";
/** Well-known contribution point for plugins supplying mentionable items and chips to a message composer. */
export const CONTRIBUTION_POINT_COMPOSER_MENTION_PROVIDERS = "composerMentionProviders";
/** Well-known contribution point for plugins rendering contextual actions, badges, or controls inside a room header. */
export const CONTRIBUTION_POINT_ROOM_HEADER_EXTENSIONS = "roomHeaderExtensions";
/** Well-known contribution point for plugins contributing panels to a room inspector or detail drawer. */
export const CONTRIBUTION_POINT_ROOM_INSPECTOR_PANELS = "roomInspectorPanels";
/** Well-known contribution point for plugins decorating teammate or room avatars with status rings, badges, or popovers. */
export const CONTRIBUTION_POINT_AVATAR_DECORATORS = "avatarDecorators";
/** Well-known contribution point for plugins attaching inline footers or event rows to chat messages. */
export const CONTRIBUTION_POINT_MESSAGE_DECORATORS = "messageDecorators";
/** Event topics that trigger an Agents roster store refresh. */
export const AGENTS_REFRESH_TOPICS = [
    "agents_changed",
    "agent_created",
    "agent_updated",
    "agent_deleted",
    "approvers_changed",
    "trusted_requesters_changed",
];
const AGENTS_REFRESH_TOPIC_SET = new Set(AGENTS_REFRESH_TOPICS);
function registerContributions(ctx, point, items) {
    if (!items)
        return;
    for (const item of items) {
        ctx.addDisposable(ctx.registerContribution(point, item.id, item, item.priority));
    }
}
/**
 * Creates the framework-neutral Agents [`ClientPlugin`] bound to `manifest` and host `adapters`.
 * Registers all routes declared in `manifest.routes` via `adapters.routeLoaders`, UI slots via
 * `adapters.slots`, live event refreshes when `"events"` is declared, and optional contribution points
 * (`composerMentionProviders`, `roomHeaderExtensions`, `roomInspectorPanels`, `avatarDecorators`,
 * `messageDecorators`).
 */
export function createAgentsExtension(manifest = createAgentsDesktopManifest(), adapters) {
    validateClientManifest(manifest);
    const store = adapters?.store ?? createAgentsStore();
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
                const sub = ctx.onEvent({ pluginId: AGENTS_PLUGIN_ID }, (event) => {
                    if (!AGENTS_REFRESH_TOPIC_SET.has(event.topic) && !event.topic.startsWith("agents."))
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
            for (const route of manifest.routes ?? []) {
                const routeLoader = adapters?.routeLoaders?.[route.routeId];
                if (routeLoader) {
                    ctx.addDisposable(ctx.registerRoute(route.routeId, routeLoader));
                }
            }
            registerContributions(ctx, CONTRIBUTION_POINT_COMPOSER_MENTION_PROVIDERS, adapters?.composerMentionProviders);
            registerContributions(ctx, CONTRIBUTION_POINT_ROOM_HEADER_EXTENSIONS, adapters?.roomHeaderExtensions);
            registerContributions(ctx, CONTRIBUTION_POINT_ROOM_INSPECTOR_PANELS, adapters?.roomInspectorPanels);
            registerContributions(ctx, CONTRIBUTION_POINT_AVATAR_DECORATORS, adapters?.avatarDecorators);
            registerContributions(ctx, CONTRIBUTION_POINT_MESSAGE_DECORATORS, adapters?.messageDecorators);
        },
    };
}
