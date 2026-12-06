import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import eslintConfigPrettier from "eslint-config-prettier";
import simpleImportSort from "eslint-plugin-simple-import-sort";
import tseslint from "typescript-eslint";

// Server-side vendor SDKs may only be imported from src/lib/clients/<vendor>.
// UI-only hook packages (e.g. `@ai-sdk/react`) are NOT restricted: they ship no
// secrets and are meant to be consumed directly from client components. If a
// package has both a server and a client surface, restrict the server entry
// only (see the `ai`/`@ai-sdk/gateway` entries) and keep the matching client
// hook package free to import. Grow this list as deps are added.
const vendorSdkRestrictedPaths = [
  {
    name: "ai",
    message:
      "Import AI SDK server functions only via src/lib/clients/ai-gateway (or the matching client). `@ai-sdk/react` hooks may be imported directly from client components.",
  },
  {
    name: "@ai-sdk/gateway",
    message: "Import AI Gateway only via src/lib/clients/ai-gateway.",
  },
  {
    name: "@neondatabase/serverless",
    message: "Import Neon only via src/lib/clients/neon.",
  },
  {
    name: "botbuilder",
    message: "Import Bot Framework only via src/lib/clients/teams.",
  },
  {
    name: "chat",
    message: "Import the Chat SDK only via src/lib/clients/teams.",
  },
  {
    name: "@chat-adapter/teams",
    message: "Import the Teams adapter only via src/lib/clients/teams.",
  },
  {
    name: "@chat-adapter/state-memory",
    message: "Import Chat SDK state only via src/lib/clients/teams.",
  },
  {
    name: "@microsoft/teams.apps",
    message: "Import the Teams SDK only via src/lib/clients/teams.",
  },
  {
    name: "@microsoft/teams.api",
    message: "Import the Teams SDK only via src/lib/clients/teams.",
  },
  {
    name: "workflow",
    message: "Import Vercel Workflow only via src/lib/clients/workflow.",
  },
  {
    name: "xlsx",
    message: "Import SheetJS only via src/lib/clients/xlsx.",
  },
];

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  ...tseslint.configs.strictTypeChecked,
  ...tseslint.configs.stylisticTypeChecked,
  {
    files: ["**/*.{ts,tsx,mts}"],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    plugins: {
      "simple-import-sort": simpleImportSort,
    },
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/consistent-type-imports": [
        "error",
        { prefer: "type-imports", fixStyle: "inline-type-imports" },
      ],
      "@typescript-eslint/no-floating-promises": "error",
      "no-console": "error",
      "simple-import-sort/imports": "error",
      "simple-import-sort/exports": "error",
      "no-restricted-imports": [
        "error",
        {
          paths: vendorSdkRestrictedPaths,
          patterns: [
            {
              group: [
                "@/features/*/*",
                "!@/features/*/client",
                "@/features/*/*/**",
              ],
              message:
                "Import features only via @/features/<feature> (public index) or its client-safe @/features/<feature>/client entry, never deep internals.",
            },
            {
              // Server-side vendor SDK subpaths. `@ai-sdk/react` is a client-only
              // hook package and is explicitly allowed everywhere.
              group: [
                "ai/*",
                "@ai-sdk/*",
                "!@ai-sdk/react",
                "@neondatabase/*",
                "botbuilder/*",
                "chat/*",
                "@chat-adapter/*",
                "@chat-adapter/*/*",
                "@microsoft/teams.*",
                "@microsoft/teams.*/*",
                "workflow/*",
              ],
              message:
                "Vendor SDKs belong in src/lib/clients/<vendor> only. Grow the allow-list there.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/lib/clients/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: [
                "@/features/*/*",
                "!@/features/*/client",
                "@/features/*/*/**",
              ],
              message:
                "Import features only via @/features/<feature> (public index) or its client-safe @/features/<feature>/client entry, never deep internals.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/lib/observability/**/*.{ts,tsx}"],
    rules: {
      "no-console": "off",
    },
  },
  {
    // Tests import feature internals directly. Vendor SDKs stay restricted.
    files: ["test/**/*.ts", "test/**/*.tsx"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: vendorSdkRestrictedPaths,
          patterns: [
            {
              group: [
                "ai/*",
                "@ai-sdk/*",
                "!@ai-sdk/react",
                "@neondatabase/*",
                "botbuilder/*",
                "chat/*",
                "@chat-adapter/*",
                "@chat-adapter/*/*",
                "@microsoft/teams.*",
                "@microsoft/teams.*/*",
                "workflow/*",
              ],
              message:
                "Vendor SDKs belong in src/lib/clients/<vendor> only. Grow the allow-list there.",
            },
          ],
        },
      ],
    },
  },
  {
    // These tests drive the AI SDK mock model (experimental_decide / decide).
    files: [
      "test/core/decisions/model-decision-maker.test.ts",
      "test/lib/clients/ai-gateway/ai-gateway-client.test.ts",
    ],
    rules: {
      "no-restricted-imports": "off",
    },
  },
  {
    files: ["**/*.{js,mjs,cjs}"],
    ...tseslint.configs.disableTypeChecked,
  },
  eslintConfigPrettier,
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "coverage/**",
    "next-env.d.ts",
    "pnpm-lock.yaml",
    // Generated by `shadcn add`; do not edit by hand (see AGENTS.md).
    "src/components/ui/**",
    // Generated by the Workflow SDK during typecheck/build.
    "src/app/.well-known/workflow/**",
  ]),
]);

export default eslintConfig;
