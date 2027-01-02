import { type ProactiveExtensionAdapters } from "../plugin.js";
import type { ClientPlugin } from "@opensecond/client-kernel";
/** Creates the Mobile client-kernel plugin registration for `@opensecond/ext-proactive`. */
export declare function createProactiveMobilePlugin(adapters?: ProactiveExtensionAdapters): ClientPlugin;
