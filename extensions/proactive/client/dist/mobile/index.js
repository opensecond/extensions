import { createProactiveMobileManifest } from "../manifest.js";
import { createProactiveExtension } from "../plugin.js";
/** Creates the Mobile client-kernel plugin registration for `@opensecond/ext-proactive`. */
export function createProactiveMobilePlugin(adapters) {
    return createProactiveExtension({
        ...adapters,
        manifest: createProactiveMobileManifest(adapters?.manifest),
    });
}
