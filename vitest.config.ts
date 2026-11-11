import { defineConfig } from "vitest/config";

export default defineConfig({
  define: {
    "import.meta.env.PUBLIC_API1_BASE_URL": JSON.stringify("http://127.0.0.1:8000"),
  },
});
