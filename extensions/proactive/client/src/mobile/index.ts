import { createProactiveMobileManifest } from "../manifest.js";
import { createProactiveExtension, type ProactiveExtensionAdapters } from "../plugin.js";
import type { ClientPlugin } from "@opensecond/client-kernel";

/** Creates the Mobile client-kernel plugin registration for `@opensecond/ext-proactive`. */
export function createProactiveMobilePlugin(adapters?: ProactiveExtensionAdapters): ClientPlugin {
  return createProactiveExtension({
    ...adapters,
    manifest: createProactiveMobileManifest(adapters?.manifest),
  });
}
