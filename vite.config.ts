// Build for Railway: TanStack Start with Nitro's `node-server` preset. The build writes a
// standalone server to `.output/server/index.mjs`, which `bun run start` runs (Railway gives
// PORT; Nitro listens on every address). Never set ssr.external or resolve.external.
import path from "node:path";

import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";
import tsConfigPaths from "vite-tsconfig-paths";

const entities = path.resolve(process.cwd(), "node_modules/entities");

export default defineConfig(({ command }) => ({
  plugins: [
    tailwindcss(),
    tsConfigPaths({ projects: ["./tsconfig.json"] }),
    tanstackStart({
      // Server-only code never reaches the browser bundle.
      importProtection: {
        behavior: "error",
        client: { files: ["**/server/**"], specifiers: ["server-only"] },
      },
      // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
      server: { entry: "server" },
    }),
    ...(command === "build" ? [nitro({ preset: "node-server" })] : []),
    viteReact(),
  ],
  resolve: {
    alias: [
      { find: "@", replacement: path.resolve(process.cwd(), "src") },
      // The email renderer needs this exact copy of "entities"; match the root name exactly.
      { find: "entities/lib/decode.js", replacement: path.join(entities, "lib/decode.js") },
      { find: "entities/lib/encode.js", replacement: path.join(entities, "lib/encode.js") },
      { find: /^entities$/, replacement: entities },
    ],
    dedupe: [
      "react",
      "react-dom",
      "react/jsx-runtime",
      "react/jsx-dev-runtime",
      "@tanstack/react-query",
      "@tanstack/query-core",
    ],
  },
  server: { host: "::", port: 8080 },
}));
