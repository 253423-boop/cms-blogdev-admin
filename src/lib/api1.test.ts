import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ApiError,
  csrfToken,
  fetchSiteMetrics,
  getSession,
  listSites,
  login,
  logout,
  requestConstruction,
  requestDeployment,
  triggerSyncMetrics,
} from "./api1";
import { validateCredentials } from "../components/auth/LoginForm";

const session = { usuario_id: "b315afb9-fc57-4ee4-8e97-91aa7771bfb7", email: "admin@example.test", rol: "ADMINISTRADOR" as const, vence_en: "2026-10-27T14:00:00Z" };

function installSessionStorage() {
  const values = new Map<string, string>();
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { sessionStorage: { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => values.set(key, value), removeItem: (key: string) => values.delete(key) } },
  });
}

function jsonResponse(body: unknown, status = 200, headers?: HeadersInit) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...headers } });
}

afterEach(() => {
  vi.unstubAllGlobals();
  delete (globalThis as { window?: unknown }).window;
});

describe("API 1 authentication client", () => {
  it("validates required login fields", () => {
    expect(validateCredentials("", "")).toBe("Introduce tu correo y contraseña.");
    expect(validateCredentials("admin@example.test", "")).toBe("Introduce tu correo y contraseña.");
    expect(validateCredentials("admin@example.test", "password")).toBeUndefined();
  });

  it("logs in with credentials and retains only the CSRF token", async () => {
    installSessionStorage();
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(session, 200, { "X-CSRF-Token": "csrf-token" }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(login("admin@example.test", "password")).resolves.toEqual(session);
    expect(fetchMock).toHaveBeenCalledWith("http://127.0.0.1:8000/auth/login", expect.objectContaining({ credentials: "include", method: "POST" }));
    expect(csrfToken()).toBe("csrf-token");
  });

  it("reports invalid credentials without exposing backend details", async () => {
    installSessionStorage();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({ detail: { codigo: "CREDENCIALES_INVALIDAS", mensaje: "No fue posible autenticar la solicitud." } }, 401)));

    await expect(login("admin@example.test", "bad-password")).rejects.toMatchObject({ status: 401, code: "CREDENCIALES_INVALIDAS" } satisfies Partial<ApiError>);
  });

  it("returns a valid session and coalesces concurrent checks", async () => {
    installSessionStorage();
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(session));
    vi.stubGlobal("fetch", fetchMock);

    await expect(Promise.all([getSession(), getSession()])).resolves.toEqual([session, session]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("rejects expired or unauthenticated sessions", async () => {
    installSessionStorage();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({ detail: { codigo: "SESION_INVALIDA", mensaje: "No fue posible autenticar la solicitud." } }, 401)));

    await expect(getSession()).rejects.toMatchObject({ status: 401, code: "SESION_INVALIDA" } satisfies Partial<ApiError>);
  });

  it("logs out with the stored CSRF token and clears it", async () => {
    installSessionStorage();
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse(session, 200, { "X-CSRF-Token": "csrf-token" }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);

    await login("admin@example.test", "password");
    await expect(logout()).resolves.toBeUndefined();
    expect(fetchMock.mock.calls[1]?.[1]).toMatchObject({ credentials: "include", headers: expect.any(Headers) });
    expect((fetchMock.mock.calls[1]?.[1] as RequestInit).headers).toBeInstanceOf(Headers);
    expect(((fetchMock.mock.calls[1]?.[1] as RequestInit).headers as Headers).get("X-CSRF-Token")).toBe("csrf-token");
    expect(csrfToken()).toBeUndefined();
  });

  it("maps network failures to a safe connection error", async () => {
    installSessionStorage();
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("network")));

    await expect(login("admin@example.test", "password")).rejects.toMatchObject({ status: 0, code: "CONEXION_NO_DISPONIBLE" } satisfies Partial<ApiError>);
  });

  it("lists sites from API 1", async () => {
    installSessionStorage();
    const sitesPayload = {
      items: [
        { sitio_id: "32ccad9c-7664-49b9-9b74-c06c6cca03e7", slug: "blogdev", nombre: "BlogDev", editorial_habilitado: true, revision_actual: 1 },
        { sitio_id: "2220a776-6889-409d-bdfc-1061c8577270", slug: "landing-profesional", nombre: "Landing Profesional", editorial_habilitado: true, revision_actual: 0 },
      ],
    };
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(sitesPayload));
    vi.stubGlobal("fetch", fetchMock);

    const result = await listSites();
    expect(result.items).toHaveLength(2);
    expect(fetchMock).toHaveBeenCalledWith("http://127.0.0.1:8000/sitios", expect.objectContaining({ credentials: "include" }));
  });

  it("fetches site metrics with optional period query parameters", async () => {
    installSessionStorage();
    const metricsPayload = {
      sitio_id: "32ccad9c-7664-49b9-9b74-c06c6cca03e7",
      periodo_inicio: "2026-10-01T00:00:00Z",
      periodo_fin: "2026-10-07T00:00:00Z",
      metricas: [{ metric_date: "2026-10-01", source: "ga4", users: 10, page_views: 25 }],
    };
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(metricsPayload));
    vi.stubGlobal("fetch", fetchMock);

    const result = await fetchSiteMetrics("32ccad9c-7664-49b9-9b74-c06c6cca03e7", "2026-10-01T00:00:00Z", "2026-10-07T00:00:00Z");
    expect(result.metricas).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledWith(
      "http://127.0.0.1:8000/sitios/32ccad9c-7664-49b9-9b74-c06c6cca03e7/metricas?periodo_inicio=2026-10-01T00%3A00%3A00Z&periodo_fin=2026-10-07T00%3A00%3A00Z",
      expect.objectContaining({ credentials: "include" }),
    );
  });

  it("triggers metric synchronization with CSRF header", async () => {
    installSessionStorage();
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse(session, 200, { "X-CSRF-Token": "csrf-token" }))
      .mockResolvedValueOnce(jsonResponse({
        site_id: "32ccad9c-7664-49b9-9b74-c06c6cca03e7",
        total_records: 12,
        details: [{ source: "ga4", records_synced: 12, status: "completed", error: null }],
      }));
    vi.stubGlobal("fetch", fetchMock);

    await login("admin@example.test", "password");
    const syncResult = await triggerSyncMetrics("32ccad9c-7664-49b9-9b74-c06c6cca03e7", { source: "all" });
    expect(syncResult.total_records).toBe(12);

    const call = fetchMock.mock.calls[1];
    expect(call?.[0]).toBe("http://127.0.0.1:8000/sitios/32ccad9c-7664-49b9-9b74-c06c6cca03e7/metricas/sincronizar");
    const init = call?.[1] as RequestInit;
    expect(init.method).toBe("POST");
    expect((init.headers as Headers).get("X-CSRF-Token")).toBe("csrf-token");
  });

  it("requests construction and deployment orders", async () => {
    installSessionStorage();
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse(session, 200, { "X-CSRF-Token": "csrf-token" }))
      .mockResolvedValueOnce(jsonResponse({ solicitud_id: "req-1", sitio_id: "s-1", revision_esperada: 1, estado: "PENDIENTE", creado_en: "2026-11-10T00:00:00Z" }))
      .mockResolvedValueOnce(jsonResponse({ orden_id: "dep-1", sitio_id: "s-1", revision_sitio: 1, estado: "PENDIENTE", creado_en: "2026-11-10T00:00:00Z" }));
    vi.stubGlobal("fetch", fetchMock);

    await login("admin@example.test", "password");
    const build = await requestConstruction("s-1", 1);
    expect(build.solicitud_id).toBe("req-1");

    const deploy = await requestDeployment("s-1", 1, "art-1");
    expect(deploy.orden_id).toBe("dep-1");
  });
});
