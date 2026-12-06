import type { NextConfig } from "next";

import { withWorkflow } from "./src/lib/clients/workflow/with-workflow";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  serverExternalPackages: [
    "@neondatabase/serverless",
    "xlsx",
    "chat",
    "@chat-adapter/teams",
    "@chat-adapter/state-memory",
    "@chat-adapter/shared",
    "@microsoft/teams.apps",
    "@microsoft/teams.api",
    "@microsoft/teams.common",
  ],
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default withWorkflow(nextConfig);
