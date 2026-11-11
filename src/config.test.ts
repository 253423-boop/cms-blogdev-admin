import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

describe("local development origin", () => {
  it("binds the panel to the same 127.0.0.1 host used by API 1", async () => {
    const config = await readFile(new URL("../astro.config.mjs", import.meta.url), "utf8");
    expect(config).toContain('host: "127.0.0.1"');
    expect(config).toContain("port: 4321");
  });
});
