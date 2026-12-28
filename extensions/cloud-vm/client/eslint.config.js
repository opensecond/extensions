import js from "@eslint/js";
import comments from "@eslint-community/eslint-plugin-eslint-comments/configs";
import prettierConfig from "eslint-config-prettier/flat";
import { defineConfig } from "eslint/config";
import tseslint from "typescript-eslint";

const CORE_RESTRICTED_MESSAGE =
  "Core files in ext-cloud-vm must stay pure, zero-I/O, and framework-neutral (only @opensecond/client-kernel and @opensecond/api-types).";
const DESKTOP_RESTRICTED_MESSAGE =
  "Desktop views in ext-cloud-vm may only import react, react/jsx-runtime, @opensecond/{api-types,client-kernel,design-tokens}, and local relative modules.";
const MOBILE_RESTRICTED_MESSAGE =
  "Mobile views in ext-cloud-vm may only import react, react/jsx-runtime, @opensecond/{api-types,client-kernel,design-tokens}, and local relative modules (no DOM or react-native).";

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

const SHARED_FORBIDDEN_IMPORTS = [
  "@opensecond/client-sync",
  "@opensecond/client-sync-node",
  "@opensecond/client-live",
  "@opensecond/client-api",
];

const SHARED_FORBIDDEN_PATTERNS = [
  "node:*",
  "react-native*",
  "react-native/*",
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
];

const DOM_RESTRICTED_GLOBALS = [
  {
    name: "Buffer",
    message: "Use Uint8Array instead of Buffer for Hermes and browser compatibility.",
  },
  {
    name: "window",
    message: "DOM globals are forbidden here.",
  },
  {
    name: "document",
    message: "DOM globals are forbidden here.",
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
    message: "DOM globals are forbidden here.",
  },
  {
    name: "HTMLElement",
    message: "DOM globals are forbidden here.",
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
          paths: [...NODE_BUILTINS, "react", "react-dom", "react-native", "expo", "electron", ...SHARED_FORBIDDEN_IMPORTS].map((name) => ({
            name,
            message: CORE_RESTRICTED_MESSAGE,
          })),
          patterns: [
            {
              group: ["react*", "react/*", "react-dom/*", ...SHARED_FORBIDDEN_PATTERNS],
              message: CORE_RESTRICTED_MESSAGE,
            },
          ],
        },
      ],
      "no-restricted-globals": ["error", ...DOM_RESTRICTED_GLOBALS],
    },
  },
  {
    files: ["src/desktop/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [...NODE_BUILTINS, "react-dom", "react-native", "expo", "electron", ...SHARED_FORBIDDEN_IMPORTS].map((name) => ({
            name,
            message: DESKTOP_RESTRICTED_MESSAGE,
          })),
          patterns: [
            {
              group: ["react-dom*", "react-dom/*", "**/*.css", ...SHARED_FORBIDDEN_PATTERNS],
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
          paths: [...NODE_BUILTINS, "react-dom", "react-native", "expo", "electron", ...SHARED_FORBIDDEN_IMPORTS].map((name) => ({
            name,
            message: MOBILE_RESTRICTED_MESSAGE,
          })),
          patterns: [
            {
              group: ["react-dom*", "react-dom/*", "**/*.css", ...SHARED_FORBIDDEN_PATTERNS],
              message: MOBILE_RESTRICTED_MESSAGE,
            },
          ],
        },
      ],
      "no-restricted-globals": ["error", ...DOM_RESTRICTED_GLOBALS],
    },
  },
  { files: ["**/*.js"], extends: [tseslint.configs.disableTypeChecked] },
  comments.recommended,
  { rules: { "@eslint-community/eslint-comments/require-description": ["error", { ignore: [] }] } },
  prettierConfig,
]);
