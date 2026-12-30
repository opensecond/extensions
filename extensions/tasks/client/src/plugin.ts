import {
  HOST_HTTP_TOKEN,
  type ClientPlugin,
  type ClientPluginContext,
  type ClientPluginHooks,
  type ClientPluginManifest,
  type HostHttpClient,
} from "@opensecond/client-kernel";
import { TASKS_PLUGIN_ID, createTasksManifest } from "./manifest.js";
import { createTasksSummaryStore, type TasksSummaryStore } from "./store.js";

/** Event topics that trigger a Tasks summary refresh. */
export const TASKS_REFRESH_TOPICS = ["tasks_changed", "work_item_updated", "proposal_updated"] as const;

const TASKS_REFRESH_TOPIC_SET: ReadonlySet<string> = new Set(TASKS_REFRESH_TOPICS);

/** Lazy UI slot loader contributed by a host shell to the Tasks extension. */
export interface TasksExtensionSlotRegistration<TComponent = unknown> {
  readonly slotId: string;
  readonly loader: () => Promise<{ default: TComponent }>;
}

/** Platform-specific adapters injected when constructing the Tasks [`ClientPlugin`]. */
export interface TasksExtensionAdapters<TSlot = unknown> {
  readonly manifest?: Partial<ClientPluginManifest>;
  readonly store?: TasksSummaryStore;
  readonly getHttp?: (ctx: ClientPluginContext) => HostHttpClient | undefined;
  readonly slots?: readonly TasksExtensionSlotRegistration<TSlot>[];
  readonly onBoot?: (ctx: ClientPluginContext) => void | Promise<void>;
  readonly onForeground?: (ctx: ClientPluginContext) => void | Promise<void>;
  readonly onServerChange?: (ctx: ClientPluginContext) => void | Promise<void>;
  readonly onSignOut?: (ctx: ClientPluginContext) => void | Promise<void>;
}

/** Creates the framework-neutral Tasks extension wired to host adapters and live event refreshes. */
export function createTasksExtension<TSlot = unknown>(adapters?: TasksExtensionAdapters<TSlot>): ClientPlugin {
  const manifest = createTasksManifest(adapters?.manifest);
  const store = adapters?.store ?? createTasksSummaryStore();
  const ownsStore = adapters?.store === undefined;
  const resolveHttp = (ctx: ClientPluginContext): HostHttpClient | undefined =>
    adapters?.getHttp ? adapters.getHttp(ctx) : ctx.getService(HOST_HTTP_TOKEN);

  const onBoot = adapters?.onBoot;
  const onForeground = adapters?.onForeground;
  const onServerChange = adapters?.onServerChange;
  const onSignOut = adapters?.onSignOut;

  const hooks: ClientPluginHooks = {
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
          if (!TASKS_REFRESH_TOPIC_SET.has(event.topic)) return;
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
