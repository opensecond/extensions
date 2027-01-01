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
  "Core code in ext-memory must stay pure, zero-I/O, and framework-neutral (only @opensecond/client-kernel and @opensecond/api-types).";

const DESKTOP_RESTRICTED_MESSAGE =
  "Desktop views in ext-memory may only import react, @opensecond/{api-types,client-kernel,design-tokens}, and local modules.";

const MOBILE_RESTRICTED_MESSAGE =
  "Mobile views in ext-memory may only import react, @opensecond/{api-types,client-kernel,design-tokens}, and local modules (no DOM, CSS, react-native, expo, Electron, or Node imports).";

const SHARED_UI_FORBIDDEN_PATHS = [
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

const SHARED_UI_FORBIDDEN_PATTERNS = [
  "node:*",
  "react-dom*",
  "react-dom/*",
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
  "*.css",
  "**/*.css",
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
          paths: [...SHARED_UI_FORBIDDEN_PATHS, "react"].map((name) => ({
            name,
            message: CORE_RESTRICTED_MESSAGE,
          })),
          patterns: [
            {
              group: [...SHARED_UI_FORBIDDEN_PATTERNS, "react*", "react/*"],
              message: CORE_RESTRICTED_MESSAGE,
            },
          ],
        },
      ],
      "no-restricted-globals": [
        "error",
        {
          name: "Buffer",
          message: "Use Uint8Array instead of Buffer for Hermes and browser compatibility.",
        },
        {
          name: "window",
          message: "DOM globals are forbidden in ext-memory core.",
        },
        {
          name: "document",
          message: "DOM globals are forbidden in ext-memory core.",
        },
        {
          name: "localStorage",
          message: "Use injected HostStorage instead of localStorage in ext-memory core.",
        },
        {
          name: "sessionStorage",
          message: "Use injected HostStorage instead of sessionStorage in ext-memory core.",
        },
        {
          name: "navigator",
          message: "DOM globals are forbidden in ext-memory core.",
        },
        {
          name: "HTMLElement",
          message: "DOM globals are forbidden in ext-memory core.",
        },
      ],
    },
  },
  {
    files: ["src/desktop/**/*.{ts,tsx}"],
    ignores: ["src/desktop/**/*.test.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: SHARED_UI_FORBIDDEN_PATHS.map((name) => ({
            name,
            message: DESKTOP_RESTRICTED_MESSAGE,
          })),
          patterns: [
            {
              group: SHARED_UI_FORBIDDEN_PATTERNS,
              message: DESKTOP_RESTRICTED_MESSAGE,
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/mobile/**/*.{ts,tsx}"],
    ignores: ["src/mobile/**/*.test.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: SHARED_UI_FORBIDDEN_PATHS.map((name) => ({
            name,
            message: MOBILE_RESTRICTED_MESSAGE,
          })),
          patterns: [
            {
              group: SHARED_UI_FORBIDDEN_PATTERNS,
              message: MOBILE_RESTRICTED_MESSAGE,
            },
          ],
        },
      ],
      "no-restricted-globals": [
        "error",
        {
          name: "Buffer",
          message: "Use Uint8Array instead of Buffer for Hermes and browser compatibility.",
        },
        {
          name: "window",
          message: "DOM globals are forbidden in ext-memory mobile views.",
        },
        {
          name: "document",
          message: "DOM globals are forbidden in ext-memory mobile views.",
        },
        {
          name: "localStorage",
          message: "Use injected HostStorage instead of localStorage in ext-memory mobile views.",
        },
        {
          name: "sessionStorage",
          message: "Use injected HostStorage instead of sessionStorage in ext-memory mobile views.",
        },
        {
          name: "navigator",
          message: "DOM globals are forbidden in ext-memory mobile views.",
        },
        {
          name: "HTMLElement",
          message: "DOM globals are forbidden in ext-memory mobile views.",
        },
      ],
    },
  },
  { files: ["**/*.js"], extends: [tseslint.configs.disableTypeChecked] },
  comments.recommended,
  { rules: { "@eslint-community/eslint-comments/require-description": ["error", { ignore: [] }] } },
  prettierConfig,
]);
