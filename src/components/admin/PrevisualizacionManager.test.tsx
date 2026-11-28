/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PrevisualizacionManager } from "./PrevisualizacionManager";
import * as api1 from "../../lib/api1";

vi.mock("../../lib/api1", async () => {
  const actual = await vi.importActual<typeof import("../../lib/api1")>("../../lib/api1");
  return {
    ...actual,
    listSites: vi.fn(),
    listPublications: vi.fn(),
    listCategories: vi.fn(),
    fetchPublicationPreviewHtml: vi.fn(),
  };
});

const mockSites: api1.Sitio[] = [
  {
    sitio_id: "site-uuid-blogdev",
    nombre: "BlogDev",
    slug: "blogdev",
    editorial_habilitado: true,
    revision_actual: 14,
  },
  {
    sitio_id: "site-uuid-landing",
    nombre: "Landing Profesional",
    slug: "landing",
    editorial_habilitado: false,
    revision_actual: 3,
  },
];

const mockCategories: api1.Categoria[] = [
  {
    categoria_id: "cat-uuid-1",
    sitio_id: "site-uuid-blogdev",
    nombre: "Arquitectura Cloud",
    slug: "arquitectura-cloud",
    revision_categoria: 1,
  },
];

const mockPublications: api1.Publicacion[] = [
  {
    publicacion_id: "pub-uuid-published",
    sitio_id: "site-uuid-blogdev",
    titulo: "Arquitectura de Despliegue con Astro",
    slug: "arquitectura-despliegue-astro",
    contenido: "<p>Contenido publicado oficial.</p>",
    estado: "PUBLICADA",
    categoria_id: "cat-uuid-1",
    plantilla_id: "00000000-0000-0000-0000-000000000000",
    revision_publicacion: 3,
    creada_en: "2026-11-14T10:00:00Z",
    actualizada_en: "2026-11-16T12:00:00Z",
  },
  {
    publicacion_id: "pub-uuid-draft",
    sitio_id: "site-uuid-blogdev",
    titulo: "Borrador de Pruebas de Seguridad",
    slug: "borrador-pruebas-seguridad",
    contenido: "<p>Notas preliminares privadas.</p>",
    estado: "BORRADOR",
    categoria_id: "cat-uuid-1",
    plantilla_id: "00000000-0000-0000-0000-000000000000",
    revision_publicacion: 1,
    creada_en: "2026-11-16T14:00:00Z",
    actualizada_en: "2026-11-16T16:00:00Z",
  },
  {
    publicacion_id: "pub-uuid-archived",
    sitio_id: "site-uuid-blogdev",
    titulo: "Registro Histórico de Servidores",
    slug: "registro-historico-servidores",
    contenido: "<p>Publicación archivada.</p>",
    estado: "ARCHIVADA",
    categoria_id: "cat-uuid-1",
    plantilla_id: "00000000-0000-0000-0000-000000000000",
    revision_publicacion: 5,
    creada_en: "2026-11-10T10:00:00Z",
    actualizada_en: "2026-11-12T12:00:00Z",
  },
];

const mockPreviewHtml = `<!doctype html><html><head><title>Test</title><style>:root { color: #4A234C; }</style></head><body><main><h1>Arquitectura</h1><article><p>Contenido oficial</p></article></main></body></html>`;

describe("PrevisualizacionManager", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.history.pushState({}, "", "/panel/previsualizacion/");

    vi.mocked(api1.listSites).mockResolvedValue({ items: mockSites });
    vi.mocked(api1.listPublications).mockResolvedValue({ items: mockPublications });
    vi.mocked(api1.listCategories).mockResolvedValue({ items: mockCategories });
    vi.mocked(api1.fetchPublicationPreviewHtml).mockResolvedValue(mockPreviewHtml);
  });

  afterEach(() => {
    cleanup();
  });

  it("renders the preview manager with real API 1 sites and publications list", async () => {
    render(<PrevisualizacionManager />);

    expect((await screen.findAllByText("Arquitectura de Despliegue con Astro")).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Borrador de Pruebas de Seguridad")).toBeDefined();
    expect(screen.getByText("Registro Histórico de Servidores")).toBeDefined();
    expect(screen.getByText("Todos (3)")).toBeDefined();
    expect(screen.getByText("Borradores (1)")).toBeDefined();
    expect(screen.getByText("Publicadas (1)")).toBeDefined();
    expect(screen.getByText("Archivadas (1)")).toBeDefined();
  });

  it("filters publications by editorial state tabs (Todos, Borradores, Publicadas, Archivadas)", async () => {
    render(<PrevisualizacionManager />);
    await screen.findByRole("heading", { name: "Arquitectura de Despliegue con Astro" });

    // Click Borradores tab
    fireEvent.click(screen.getByRole("tab", { name: /Borradores/i }));
    expect((await screen.findAllByText("Borrador de Pruebas de Seguridad")).length).toBeGreaterThanOrEqual(1);

    // Click Publicadas tab
    fireEvent.click(screen.getByRole("tab", { name: /Publicadas/i }));
    expect((await screen.findAllByText("Arquitectura de Despliegue con Astro")).length).toBeGreaterThanOrEqual(1);

    // Click Archivadas tab
    fireEvent.click(screen.getByRole("tab", { name: /Archivadas/i }));
    expect((await screen.findAllByText("Registro Histórico de Servidores")).length).toBeGreaterThanOrEqual(1);
  });

  it("searches publications by text query", async () => {
    render(<PrevisualizacionManager />);
    await screen.findByRole("heading", { name: "Arquitectura de Despliegue con Astro" });

    const searchInput = screen.getByPlaceholderText(/Buscar artículo/i);
    fireEvent.change(searchInput, { target: { value: "seguridad" } });

    expect((await screen.findAllByText("Borrador de Pruebas de Seguridad")).length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText("Registro Histórico de Servidores")).toBeNull();
  });

  it("loads and displays the safe sandboxed iframe with preview HTML from API 1", async () => {
    render(<PrevisualizacionManager />);
    await screen.findByRole("heading", { name: "Arquitectura de Despliegue con Astro" });

    await waitFor(() => {
      expect(api1.fetchPublicationPreviewHtml).toHaveBeenCalledWith("pub-uuid-published");
    });

    const iframe = screen.getByTitle(/Previsualización de Arquitectura de Despliegue con Astro/i);
    expect(iframe).toBeDefined();
    expect(iframe.getAttribute("sandbox")).toBe("allow-same-origin");
    expect(iframe.getAttribute("srcdoc")).toBe(mockPreviewHtml);
  });

  it("switches viewport modes between desktop, tablet, and mobile", async () => {
    render(<PrevisualizacionManager />);
    await screen.findByRole("heading", { name: "Arquitectura de Despliegue con Astro" });

    const tabletBtn = screen.getByRole("button", { name: /Tableta/i });
    fireEvent.click(tabletBtn);
    expect(screen.getByText(/768 px/i)).toBeDefined();

    const mobileBtn = screen.getByRole("button", { name: /Móvil/i });
    fireEvent.click(mobileBtn);
    expect(screen.getByText(/390 px/i)).toBeDefined();

    const desktopBtn = screen.getByRole("button", { name: /Escritorio/i });
    fireEvent.click(desktopBtn);
    expect(screen.getAllByText(/100%/i).length).toBeGreaterThanOrEqual(1);
  });

  it("displays appropriate link back to the editor (Borradores vs Publicaciones vs Archivada)", async () => {
    render(<PrevisualizacionManager />);
    await screen.findByRole("heading", { name: "Arquitectura de Despliegue con Astro" });

    // Initially selected is published article
    const editPubLink = screen.getByRole("link", { name: /Editar en Publicaciones/i });
    expect(editPubLink.getAttribute("href")).toBe("/panel/publicaciones/?id=pub-uuid-published");

    // Click on draft in the list
    fireEvent.click(screen.getByText("Borrador de Pruebas de Seguridad"));
    await waitFor(() => {
      const editDraftLink = screen.getByRole("link", { name: /Editar en Borradores/i });
      expect(editDraftLink.getAttribute("href")).toBe("/panel/borradores/?id=pub-uuid-draft");
    });

    // Click on archived in the list
    fireEvent.click(screen.getByText("Registro Histórico de Servidores"));
    await waitFor(() => {
      const viewArchivedLink = screen.getByRole("link", { name: /Consultar en Publicaciones/i });
      expect(viewArchivedLink.getAttribute("href")).toBe("/panel/publicaciones/?id=pub-uuid-archived&action=view");
    });
  });

  it("handles non-existent publication ID from URL query param gracefully", async () => {
    window.history.pushState({}, "", "/panel/previsualizacion/?id=non-existent-uuid");

    render(<PrevisualizacionManager />);
    await screen.findByRole("heading", { name: "Arquitectura de Despliegue con Astro" });

    expect(screen.getByText(/El identificador especificado en la URL no existe o fue eliminado/i)).toBeDefined();
    // Falls back to the first available publication
    await waitFor(() => {
      expect(api1.fetchPublicationPreviewHtml).toHaveBeenCalledWith("pub-uuid-published");
    });
  });

  it("handles sites with editorial disabled (e.g. Landing Profesional)", async () => {
    render(<PrevisualizacionManager />);
    await screen.findByRole("heading", { name: "Arquitectura de Despliegue con Astro" });

    const siteSelector = screen.getByRole("combobox");
    fireEvent.change(siteSelector, { target: { value: "site-uuid-landing" } });

    await waitFor(() => {
      expect(screen.getByText(/es un sitio estático cuya gestión editorial está deshabilitada/i)).toBeDefined();
    });
  });

  it("falls back to local demonstration mode when backend API is offline", async () => {
    vi.mocked(api1.listSites).mockRejectedValueOnce(new Error("Network Error"));

    render(<PrevisualizacionManager />);

    expect(await screen.findByText(/Modo de demostración local activo/i)).toBeDefined();
    expect((await screen.findAllByText("Optimizando la Compilación Estática con Astro SSG y Docker")).length).toBeGreaterThanOrEqual(1);
  });

  it("reloads preview HTML when refresh button is clicked", async () => {
    render(<PrevisualizacionManager />);
    await screen.findByRole("heading", { name: "Arquitectura de Despliegue con Astro" });

    await waitFor(() => {
      expect(api1.fetchPublicationPreviewHtml).toHaveBeenCalledTimes(1);
    });

    const refreshBtn = screen.getByRole("button", { name: /Recargar/i });
    fireEvent.click(refreshBtn);

    await waitFor(() => {
      expect(api1.fetchPublicationPreviewHtml).toHaveBeenCalledTimes(2);
    });
  });
});
