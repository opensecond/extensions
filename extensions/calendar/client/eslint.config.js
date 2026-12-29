import js from "@eslint/js";
import comments from "@eslint-community/eslint-plugin-eslint-comments/configs";
import prettierConfig from "eslint-config-prettier/flat";
import { defineConfig } from "eslint/config";
import tseslint from "typescript-eslint";

const NODE_BUILTINS = [
  "fs",
  "path",
  "net",
  "tls",
  "http",
  "https",
  "crypto",
  "stream",
  "zlib",
  "buffer",
  "child_process",
  "os",
  "url",
  "util",
  "events",
  "worker_threads",
  "dns",
  "dgram",
  "timers",
  "process",
];

const CORE_RESTRICTED_MESSAGE =
  "Core code in extensions/calendar/client/src must stay pure, zero-I/O, and framework-neutral (only @opensecond/client-kernel and @opensecond/api-types).";

const DESKTOP_RESTRICTED_MESSAGE =
  "Desktop views in extensions/calendar/client/src/desktop may import only react, react/jsx-runtime, @opensecond/{api-types,client-kernel,design-tokens}, and local relative modules (no CSS, native, Electron, or Node imports).";

const MOBILE_RESTRICTED_MESSAGE =
  "Mobile views in extensions/calendar/client/src/mobile may import only react, react/jsx-runtime, @opensecond/{api-types,client-kernel,design-tokens}, and local relative modules (no DOM, CSS, react-native, expo, Electron, or Node imports).";

const SHARED_UI_DISALLOWED_PATHS = [
  ...NODE_BUILTINS,
  "react-dom",
  "react-native",
  "expo",
  "electron",
  "@opensecond/client-sync",
  "@opensecond/client-sync-node",
  "@opensecond/client-live",
  "@opensecond/client-api",
];

const SHARED_UI_DISALLOWED_PATTERNS = [
  "node:*",
  "react-dom/*",
  "react-native/*",
  "react-native-*",
  "expo*",
  "expo/*",
  "electron*",
  "electron/*",
  "apps/*",
  "**/apps/**",
  "@opensecond/client-sync*",
  "@opensecond/client-sync/*",
  "@opensecond/client-sync-node/*",
  "@opensecond/client-live*",
  "@opensecond/client-live/*",
  "@opensecond/client-api*",
  "@opensecond/client-api/*",
  "@opensecond/ext-*",
  "@opensecond/ext-*/*",
  "**/*.css",
];

const NO_DOM_GLOBALS = [
  {
    name: "Buffer",
    message: "Use Uint8Array instead of Buffer for React Native Hermes and browser compatibility.",
  },
  {
    name: "window",
    message: "DOM globals are forbidden in this layer.",
  },
  {
    name: "document",
    message: "DOM globals are forbidden in this layer.",
  },
  {
    name: "localStorage",
    message: "Use injected HostStorage instead of localStorage.",
  },
  {
    name: "sessionStorage",
    message: "Use injected HostStorage instead of sessionStorage.",
  },
  {
    name: "navigator",
    message: "DOM globals are forbidden in this layer.",
  },
  {
    name: "HTMLElement",
    message: "DOM globals are forbidden in this layer.",
  },
];

export default defineConfig([
  { ignores: ["node_modules/**", "dist/**"] },
  js.configs.recommended,
  tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/ban-ts-comment": ["error", { "ts-expect-error": "allow-with-description", minimumDescriptionLength: 10 }],
      "@typescript-eslint/no-floating-promises": ["error", { ignoreVoid: false }],
      "@typescript-eslint/no-misused-promises": "error",
      "no-console": "error",
    },
  },
  {
    files: ["src/*.ts"],
    ignores: ["src/*.test.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [...SHARED_UI_DISALLOWED_PATHS, "react"].map((name) => ({
            name,
            message: CORE_RESTRICTED_MESSAGE,
          })),
          patterns: [
            {
              group: [...SHARED_UI_DISALLOWED_PATTERNS, "react*", "react/*"],
              message: CORE_RESTRICTED_MESSAGE,
            },
          ],
        },
      ],
      "no-restricted-globals": ["error", ...NO_DOM_GLOBALS],
    },
  },
  {
    files: ["src/desktop/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: SHARED_UI_DISALLOWED_PATHS.map((name) => ({
            name,
            message: DESKTOP_RESTRICTED_MESSAGE,
          })),
          patterns: [
            {
              group: SHARED_UI_DISALLOWED_PATTERNS,
              message: DESKTOP_RESTRICTED_MESSAGE,
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/mobile/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: SHARED_UI_DISALLOWED_PATHS.map((name) => ({
            name,
            message: MOBILE_RESTRICTED_MESSAGE,
          })),
          patterns: [
            {
              group: SHARED_UI_DISALLOWED_PATTERNS,
              message: MOBILE_RESTRICTED_MESSAGE,
            },
          ],
        },
      ],
      "no-restricted-globals": ["error", ...NO_DOM_GLOBALS],
    },
  },
  { files: ["**/*.js"], extends: [tseslint.configs.disableTypeChecked] },
  comments.recommended,
  { rules: { "@eslint-community/eslint-comments/require-description": ["error", { ignore: [] }] } },
  prettierConfig,
]);
