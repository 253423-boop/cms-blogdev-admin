import { defineConfig } from "astro/config";
import react from "@astrojs/react";
import node from "@astrojs/node";

export default defineConfig({
  integrations: [react()],
  adapter: node({ mode: "standalone" }),
  output: "server",
  server: { host: "127.0.0.1", port: 4321 },
});
