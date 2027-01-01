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
  "os",
  "stream",
  "url",
  "util",
  "zlib",
  "buffer",
  "child_process",
  "events",
  "worker_threads",
  "dns",
  "dgram",
  "timers",
  "process",
];

const CORE_RESTRICTED_MESSAGE = "Core code in ext-tasks must stay pure, zero-I/O, framework-neutral, and isolated from other extensions.";

const DESKTOP_RESTRICTED_MESSAGE =
  "Desktop views in ext-tasks may only import react, @opensecond/{api-types,client-kernel,design-tokens}, and local modules.";

const MOBILE_RESTRICTED_MESSAGE =
  "Mobile views in ext-tasks may only import react, @opensecond/{api-types,client-kernel,design-tokens}, and local modules with zero DOM globals.";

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
  "*.css",
  "**/*.css",
];

const NO_DOM_GLOBALS = [
  {
    name: "Buffer",
    message: "Use Uint8Array instead of Buffer for Hermes and browser compatibility.",
  },
  {
    name: "window",
    message: "Do not reference DOM globals inside this module.",
  },
  {
    name: "document",
    message: "Do not reference DOM globals inside this module.",
  },
  {
    name: "localStorage",
    message: "Do not reference DOM globals inside this module.",
  },
  {
    name: "sessionStorage",
    message: "Do not reference DOM globals inside this module.",
  },
  {
    name: "navigator",
    message: "Do not reference DOM globals inside this module.",
  },
  {
    name: "HTMLElement",
    message: "Do not reference DOM globals inside this module.",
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
    files: ["src/*.ts", "src/api/**/*.ts", "src/model/**/*.ts"],
    ignores: ["src/**/*.test.ts", "src/**/*.spec.ts"],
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
      "no-restricted-globals": ["error", ...NO_DOM_GLOBALS],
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
      "no-restricted-globals": ["error", ...NO_DOM_GLOBALS],
    },
  },
  { files: ["**/*.js"], extends: [tseslint.configs.disableTypeChecked] },
  comments.recommended,
  { rules: { "@eslint-community/eslint-comments/require-description": ["error", { ignore: [] }] } },
  prettierConfig,
]);
