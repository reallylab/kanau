import solid from "@solidjs/vite-plugin"
import tailwindcss from "@tailwindcss/vite"
import { fileRoutes } from "filesystem-routing/vite"
import { defineConfig } from "vite"
import { studyVault } from "./src/server/vite-plugin.ts"

export default defineConfig({
  plugins: [
    // Start mode: src/App.tsx + src/Document.tsx replace index.html and the entry file.
    // serverFunctions: "use server" functions run in the local Node server (vault access).
    solid({ start: true, serverFunctions: true }),
    // Scans src/routes; the generated declaration keeps `paths` typed.
    fileRoutes({ types: "src/file-routes.d.ts" }),
    tailwindcss(),
    // /__study/events (live sync) and /__study/raw/* (attachments, papers).
    studyVault(),
  ],
  // Local only (CLAUDE.md §1.6).
  server: { host: "localhost", watch: { ignored: ["**/study/**"] } },
  preview: { host: "localhost" },
  // ui-sdk: pre-bundling @ui-sdk/core makes @ui-sdk/solid components throw in dev.
  optimizeDeps: { exclude: ["@ui-sdk/core"] },
})
