import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import eslintConfigPrettier from "eslint-config-prettier";
import simpleImportSort from "eslint-plugin-simple-import-sort";
import tseslint from "typescript-eslint";

// Vendor SDKs may only be imported from src/lib/clients/<vendor>. Grow this list as deps are added.
const vendorSdkRestrictedPaths = [
  {
    name: "ai",
    message:
      "Import AI SDK only via src/lib/clients/ai-gateway (or the matching client).",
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
    name: "workflow",
    message: "Import Vercel Workflow only via src/lib/clients/workflow.",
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
              group: ["@/features/*/*", "@/features/*/*/**"],
              message:
                "Import features only via @/features/<feature> (public index), never deep internals.",
            },
            {
              group: [
                "ai/*",
                "@ai-sdk/*",
                "@neondatabase/*",
                "botbuilder/*",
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
              group: ["@/features/*/*", "@/features/*/*/**"],
              message:
                "Import features only via @/features/<feature> (public index), never deep internals.",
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
  ]),
]);

export default eslintConfig;
