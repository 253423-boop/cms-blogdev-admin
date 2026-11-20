import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ApiError,
  archivePublication,
  createCategory,
  createPublication,
  csrfToken,
  deleteCategory,
  fetchActivities,
  fetchPublicationPreviewHtml,
  fetchSiteMetrics,
  generateIdempotencyKey,
  getCategory,
  getSession,
  getStandardTemplate,
  listCategories,
  listPublications,
  listSites,
  login,
  logout,
  publishPublication,
  requestConstruction,
  requestDeployment,
  triggerSyncMetrics,
  updateCategory,
  updatePublication,
  updateStandardTemplate,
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

  it("requests construction and deployment orders with strict payload", async () => {
    installSessionStorage();
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse(session, 200, { "X-CSRF-Token": "csrf-token" }))
      .mockResolvedValueOnce(jsonResponse({ solicitud_id: "req-1", sitio_id: "s-1", revision_sitio: 1, estado: "PENDIENTE", creado_en: "2026-11-10T00:00:00Z" }))
      .mockResolvedValueOnce(jsonResponse({ orden_id: "dep-1", solicitud_id: "req-1", sitio_id: "s-1", revision_sitio: 1, estado: "PENDIENTE", creado_en: "2026-11-10T00:00:00Z" }));
    vi.stubGlobal("fetch", fetchMock);

    await login("admin@example.test", "password");
    const build = await requestConstruction("s-1", 1);
    expect(build.solicitud_id).toBe("req-1");

    const deploy = await requestDeployment("s-1", "req-1", 1, "c0ffee00-1111-4000-8000-000000000000");
    expect(deploy.orden_id).toBe("dep-1");

    // Validar contrato estricto de requestDeployment
    const deployCall = fetchMock.mock.calls[2];
    expect(deployCall?.[0]).toBe("http://127.0.0.1:8000/sitios/s-1/despliegues");
    const deployInit = deployCall?.[1] as RequestInit;
    expect(deployInit.method).toBe("POST");
    expect((deployInit.headers as Headers).get("Idempotency-Key")).toBe("c0ffee00-1111-4000-8000-000000000000");
    expect((deployInit.headers as Headers).get("X-CSRF-Token")).toBe("csrf-token");

    const parsedBody = JSON.parse(deployInit.body as string);
    expect(parsedBody).toEqual({
      solicitud_id: "req-1",
      revision_sitio: 1,
    });
    // Garantizar que no se envíe artefacto_id ni campos no admitidos por Pydantic extra="forbid"
    expect(parsedBody).not.toHaveProperty("artefacto_id");
  });

  describe("Idempotency key generation and enforcement", () => {
    it("generates compliant UUIDv4 format using crypto.randomUUID", () => {
      const key1 = generateIdempotencyKey();
      const key2 = generateIdempotencyKey();
      const uuidv4Regex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

      expect(key1).toMatch(uuidv4Regex);
      expect(key2).toMatch(uuidv4Regex);
      expect(key1).not.toBe(key2);
      expect(key1).not.toBe("00000000-0000-4000-8000-000000000000");
    });

    it("falls back to crypto.getRandomValues when crypto.randomUUID is not present", () => {
      const originalCrypto = globalThis.crypto;
      const fakeCrypto = {
        getRandomValues: (buffer: Uint8Array) => originalCrypto.getRandomValues(buffer),
      } as Crypto;

      Object.defineProperty(globalThis, "crypto", {
        configurable: true,
        value: fakeCrypto,
      });

      try {
        const key = generateIdempotencyKey();
        const uuidv4Regex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
        expect(key).toMatch(uuidv4Regex);
        expect(key).not.toBe("00000000-0000-4000-8000-000000000000");
      } finally {
        Object.defineProperty(globalThis, "crypto", {
          configurable: true,
          value: originalCrypto,
        });
      }
    });

    it("throws a controlled error when cryptographic API is unavailable", () => {
      const originalCrypto = globalThis.crypto;
      Object.defineProperty(globalThis, "crypto", {
        configurable: true,
        value: undefined,
      });

      try {
        expect(() => generateIdempotencyKey()).toThrow(/entorno criptográfico no disponible/i);
      } finally {
        Object.defineProperty(globalThis, "crypto", {
          configurable: true,
          value: originalCrypto,
        });
      }
    });

    it("generates unique idempotency keys across independent requestDeployment calls when none is provided", async () => {
      installSessionStorage();
      const fetchMock = vi.fn()
        .mockResolvedValueOnce(jsonResponse(session, 200, { "X-CSRF-Token": "csrf-token" }))
        .mockResolvedValueOnce(jsonResponse({ orden_id: "dep-1", solicitud_id: "req-1", sitio_id: "s-1", revision_sitio: 1, estado: "PENDIENTE" }))
        .mockResolvedValueOnce(jsonResponse({ orden_id: "dep-2", solicitud_id: "req-2", sitio_id: "s-1", revision_sitio: 2, estado: "PENDIENTE" }));
      vi.stubGlobal("fetch", fetchMock);

      await login("admin@example.test", "password");
      await requestDeployment("s-1", "req-1", 1);
      await requestDeployment("s-1", "req-2", 2);

      const call1Header = (fetchMock.mock.calls[1][1] as RequestInit).headers as Headers;
      const call2Header = (fetchMock.mock.calls[2][1] as RequestInit).headers as Headers;

      const key1 = call1Header.get("Idempotency-Key");
      const key2 = call2Header.get("Idempotency-Key");

      expect(key1).toBeTruthy();
      expect(key2).toBeTruthy();
      expect(key1).not.toBe(key2);
      expect(key1).not.toBe("00000000-0000-4000-8000-000000000000");
    });
  });

  it("fetches activity logs with pagination and filters", async () => {
    installSessionStorage();
    const activityPayload = {
      items: [
        {
          actividad_id: "act-1",
          sitio_id: "s-1",
          sitio_nombre: "BlogDev",
          usuario_id: "u-1",
          usuario_email: "admin@example.test",
          tipo_accion: "PUBLICACION_PUBLICADA",
          modulo: "PUBLICACIONES",
          recurso_id: "p-1",
          recurso_nombre: "Post sobre ASTRO",
          estado_resultado: "EXITO",
          metadatos: { revision_sitio: 2 },
          creado_en: "2026-11-16T12:00:00Z",
        },
      ],
      total: 1,
      limit: 10,
      offset: 0,
    };
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(activityPayload));
    vi.stubGlobal("fetch", fetchMock);

    const result = await fetchActivities({ limit: 10, offset: 0, modulo: "PUBLICACIONES" });
    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.tipo_accion).toBe("PUBLICACION_PUBLICADA");
    expect(fetchMock).toHaveBeenCalledWith(
      "http://127.0.0.1:8000/actividad?limit=10&offset=0&modulo=PUBLICACIONES",
      expect.objectContaining({ credentials: "include" })
    );
  });

  it("lists categories for a given site", async () => {
    installSessionStorage();
    const categoriesPayload = {
      items: [
        {
          categoria_id: "c-1",
          sitio_id: "s-1",
          nombre: "Desarrollo",
          slug: "desarrollo",
          descripcion: "Artículos de desarrollo",
          revision_categoria: 1,
        },
      ],
    };
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(categoriesPayload));
    vi.stubGlobal("fetch", fetchMock);

    const result = await listCategories("s-1");
    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.nombre).toBe("Desarrollo");
    expect(fetchMock).toHaveBeenCalledWith(
      "http://127.0.0.1:8000/categorias?sitio_id=s-1",
      expect.objectContaining({ credentials: "include" })
    );
  });

  it("lists publications with optional filters", async () => {
    installSessionStorage();
    const publicationsPayload = {
      items: [
        {
          publicacion_id: "p-1",
          sitio_id: "s-1",
          titulo: "Primer Post",
          slug: "primer-post",
          contenido: "<p>Contenido</p>",
          estado: "BORRADOR",
          categoria_id: "c-1",
          plantilla_id: "tpl-1",
          revision_publicacion: 1,
          creada_en: "2026-11-16T10:00:00Z",
          actualizada_en: "2026-11-16T10:00:00Z",
        },
      ],
    };
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(publicationsPayload));
    vi.stubGlobal("fetch", fetchMock);

    const result = await listPublications("s-1", { estado: "BORRADOR" });
    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.titulo).toBe("Primer Post");
    expect(fetchMock).toHaveBeenCalledWith(
      "http://127.0.0.1:8000/publicaciones?sitio_id=s-1&estado=BORRADOR",
      expect.objectContaining({ credentials: "include" })
    );
  });

  it("creates, updates, publishes and archives a publication with CSRF and revision", async () => {
    installSessionStorage();
    const draft = {
      publicacion_id: "p-1",
      sitio_id: "s-1",
      titulo: "Post Inicial",
      slug: "post-inicial",
      contenido: "<p>Hola mundo</p>",
      estado: "BORRADOR",
      categoria_id: "c-1",
      plantilla_id: "tpl-1",
      revision_publicacion: 1,
      creada_en: "2026-11-16T10:00:00Z",
      actualizada_en: "2026-11-16T10:00:00Z",
    };
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse(session, 200, { "X-CSRF-Token": "csrf-token" }))
      .mockResolvedValueOnce(jsonResponse(draft, 201))
      .mockResolvedValueOnce(jsonResponse({ publicacion: { ...draft, revision_publicacion: 2 }, revision_sitio: 3 }))
      .mockResolvedValueOnce(jsonResponse({ publicacion: { ...draft, estado: "PUBLICADA", revision_publicacion: 3 }, revision_sitio: 4 }))
      .mockResolvedValueOnce(jsonResponse({ publicacion: { ...draft, estado: "ARCHIVADA", revision_publicacion: 4 }, revision_sitio: 5 }));
    vi.stubGlobal("fetch", fetchMock);

    await login("admin@example.test", "password");

    const created = await createPublication({ sitio_id: "s-1", titulo: "Post Inicial" });
    expect(created.publicacion_id).toBe("p-1");

    const updated = await updatePublication("p-1", { revision_esperada: 1, titulo: "Post Actualizado" });
    expect(updated.publicacion.revision_publicacion).toBe(2);

    const published = await publishPublication("p-1", 2);
    expect(published.publicacion.estado).toBe("PUBLICADA");

    const archived = await archivePublication("p-1", 3);
    expect(archived.publicacion.estado).toBe("ARCHIVADA");
  });

  it("creates, updates, retrieves and deletes a category with CSRF and revision", async () => {
    installSessionStorage();
    const mockCat = {
      categoria_id: "cat-1",
      sitio_id: "s-1",
      nombre: "Cloud & Dev",
      slug: "cloud-dev",
      descripcion: "Artículos de infraestructura",
      revision_categoria: 1,
    };
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse(session, 200, { "X-CSRF-Token": "csrf-token" }))
      .mockResolvedValueOnce(jsonResponse(mockCat, 201))
      .mockResolvedValueOnce(jsonResponse(mockCat, 200))
      .mockResolvedValueOnce(jsonResponse({ categoria: { ...mockCat, revision_categoria: 2, nombre: "Cloud Moderno" }, revision_sitio: 4 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);

    await login("admin@example.test", "password");

    const created = await createCategory({
      sitio_id: "s-1",
      nombre: "Cloud & Dev",
      slug: "cloud-dev",
      descripcion: "Artículos de infraestructura",
    });
    expect(created.categoria_id).toBe("cat-1");
    expect(fetchMock).toHaveBeenCalledWith(
      "http://127.0.0.1:8000/categorias",
      expect.objectContaining({ method: "POST" }),
    );

    const fetched = await getCategory("cat-1");
    expect(fetched.slug).toBe("cloud-dev");
    expect(fetchMock).toHaveBeenCalledWith(
      "http://127.0.0.1:8000/categorias/cat-1",
      expect.objectContaining({ credentials: "include" }),
    );

    const updated = await updateCategory("cat-1", {
      revision_esperada: 1,
      nombre: "Cloud Moderno",
    });
    expect(updated.categoria.nombre).toBe("Cloud Moderno");
    expect(updated.categoria.revision_categoria).toBe(2);
    expect(updated.revision_sitio).toBe(4);
    expect(fetchMock).toHaveBeenCalledWith(
      "http://127.0.0.1:8000/categorias/cat-1",
      expect.objectContaining({ method: "PATCH" }),
    );

    await expect(deleteCategory("cat-1", 2)).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledWith(
      "http://127.0.0.1:8000/categorias/cat-1?revision_esperada=2",
      expect.objectContaining({ method: "DELETE" }),
    );
  });

  it("retrieves and updates the standard template with CSRF and revision control", async () => {
    installSessionStorage();
    const mockTemplate = {
      plantilla_id: "tpl-uuid-1",
      nombre: "Estándar",
      estructura: {
        secciones: ["titulo", "contenido"],
        tema: { color_principal: "#4A234C", ancho_contenido_px: 760 },
      },
      revision_plantilla: 3,
    };
    const updatedStructure = {
      secciones: ["titulo", "contenido"] as ("titulo" | "contenido")[],
      tema: { color_principal: "#7A3B7D", ancho_contenido_px: 800 },
    };
    const mockMutationResponse = {
      plantilla: {
        ...mockTemplate,
        estructura: updatedStructure,
        revision_plantilla: 4,
      },
      revisiones_sitio_afectadas: [
        { sitio_id: "site-uuid-1", revision_sitio: 15 },
      ],
    };

    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse(session, 200, { "X-CSRF-Token": "csrf-token" }))
      .mockResolvedValueOnce(jsonResponse(mockTemplate, 200))
      .mockResolvedValueOnce(jsonResponse(mockMutationResponse, 200));
    vi.stubGlobal("fetch", fetchMock);

    await login("admin@example.test", "password");

    const template = await getStandardTemplate();
    expect(template.nombre).toBe("Estándar");
    expect(template.revision_plantilla).toBe(3);
    expect(fetchMock).toHaveBeenCalledWith(
      "http://127.0.0.1:8000/plantillas/estandar",
      expect.objectContaining({ credentials: "include" })
    );

    const mutation = await updateStandardTemplate({
      revision_esperada: 3,
      estructura: updatedStructure,
    });
    expect(mutation.plantilla.revision_plantilla).toBe(4);
    expect(mutation.plantilla.estructura.tema.color_principal).toBe("#7A3B7D");
    expect(mutation.plantilla.estructura.tema.ancho_contenido_px).toBe(800);
    expect(mutation.revisiones_sitio_afectadas[0]?.revision_sitio).toBe(15);
    expect(fetchMock).toHaveBeenCalledWith(
      "http://127.0.0.1:8000/plantillas/estandar",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({
          revision_esperada: 3,
          estructura: updatedStructure,
        }),
      })
    );
  });

  it("retrieves private publication preview HTML with proper security and auth", async () => {
    installSessionStorage();
    const mockHtml = "<!doctype html><html><head><title>Preview</title></head><body><h1>Preview</h1></body></html>";
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse(session, 200, { "X-CSRF-Token": "csrf-preview-token" }))
      .mockResolvedValueOnce(new Response(mockHtml, { status: 200, headers: { "Content-Type": "text/html" } }))
      .mockResolvedValueOnce(new Response("Not Found", { status: 404 }))
      .mockResolvedValueOnce(new Response("Unauthorized", { status: 401 }));
    vi.stubGlobal("fetch", fetchMock);

    await login("admin@example.test", "password");

    const html = await fetchPublicationPreviewHtml("pub-uuid-1234");
    expect(html).toContain("<!doctype html>");
    expect(html).toContain("Preview");
    expect(fetchMock).toHaveBeenCalledWith(
      "http://127.0.0.1:8000/publicaciones/pub-uuid-1234/preview",
      expect.objectContaining({
        credentials: "include",
      })
    );

    // 404 handling
    await expect(fetchPublicationPreviewHtml("non-existent-uuid")).rejects.toThrow(ApiError);

    // 401 handling
    await expect(fetchPublicationPreviewHtml("unauthorized-uuid")).rejects.toThrow(ApiError);
  });
});
