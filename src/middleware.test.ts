import { afterEach, describe, expect, it, vi } from "vitest";
import { guardAdminRoute } from "./lib/route-guard";

function contextFor(path: string) {
  const url = new URL(path, "http://127.0.0.1:4321");
  return {
    url,
    request: new Request(url),
    redirect: (target: string) => Response.redirect(new URL(target, url), 302),
  };
}

afterEach(() => vi.unstubAllGlobals());

describe("administrative route middleware", () => {
  it("redirects unauthenticated panel requests before rendering", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 401 })));
    const next = vi.fn();

    const response = await guardAdminRoute(contextFor("/panel/"), next);
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("http://127.0.0.1:4321/login/?reason=sesion");
    expect(next).not.toHaveBeenCalled();
  });

  it("renders a valid session and forwards its renewed cookie", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 200, headers: { "Set-Cookie": "cms_blogdev_session=renewed; HttpOnly; Path=/" } })));
    const next = vi.fn().mockResolvedValue(new Response("protected"));

    const response = await guardAdminRoute(contextFor("/panel/"), next);
    expect(await response.text()).toBe("protected");
    expect(response.headers.get("set-cookie")).toContain("cms_blogdev_session=renewed");
    expect(next).toHaveBeenCalledOnce();
  });
});
