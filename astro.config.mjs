import { defineConfig } from "astro/config";
import react from "@astrojs/react";
import vercel from "@astrojs/vercel";

export default defineConfig({
  integrations: [react()],
  adapter: vercel({
    webAnalytics: { enabled: false },
  }),
  output: "server",
  server: { host: "127.0.0.1", port: 4321 },
});
