/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PublicacionesManager } from "./PublicacionesManager";
import * as api1 from "../../lib/api1";

vi.mock("../../lib/api1", async () => {
  const actual = await vi.importActual<typeof import("../../lib/api1")>("../../lib/api1");
  return {
    ...actual,
    listSites: vi.fn(),
    listCategories: vi.fn(),
    listPublications: vi.fn(),
    createPublication: vi.fn(),
    updatePublication: vi.fn(),
    publishPublication: vi.fn(),
    archivePublication: vi.fn(),
    fetchPublicationPreviewHtml: vi.fn(),
  };
});

const mockSites: api1.Sitio[] = [
  {
    sitio_id: "site-1",
    nombre: "BlogDev",
    slug: "blogdev",
    editorial_habilitado: true,
    revision_actual: 5,
  },
  {
    sitio_id: "site-2",
    nombre: "Landing Profesional",
    slug: "landing",
    editorial_habilitado: false,
    revision_actual: 2,
  },
];

const mockCategories: api1.Categoria[] = [
  {
    categoria_id: "cat-1",
    sitio_id: "site-1",
    nombre: "Frontend & Astro",
    slug: "frontend-astro",
    revision_categoria: 1,
  },
  {
    categoria_id: "cat-2",
    sitio_id: "site-1",
    nombre: "DevOps & Cloud",
    slug: "devops-cloud",
    revision_categoria: 1,
  },
];

const mockPublications: api1.Publicacion[] = [
  {
    publicacion_id: "pub-1",
    sitio_id: "site-1",
    titulo: "Arquitectura Hexagonal con Astro y FastAPI",
    slug: "arquitectura-hexagonal-astro-fastapi",
    contenido: "<p>Contenido detallado de arquitectura</p>",
    estado: "PUBLICADA",
    categoria_id: "cat-1",
    plantilla_id: "tpl-1",
    revision_publicacion: 3,
    creada_en: "2026-11-10T10:00:00Z",
    actualizada_en: "2026-11-15T12:00:00Z",
  },
  {
    publicacion_id: "pub-2",
    sitio_id: "site-1",
    titulo: "Guía Avanzada de Docker",
    slug: "guia-avanzada-docker",
    contenido: "<p>Borrador preliminar de contenedores</p>",
    estado: "BORRADOR",
    categoria_id: "cat-2",
    plantilla_id: "tpl-1",
    revision_publicacion: 1,
    creada_en: "2026-11-16T11:00:00Z",
    actualizada_en: "2026-11-16T13:00:00Z",
  },
  {
    publicacion_id: "pub-3",
    sitio_id: "site-1",
    titulo: "Artículo Obsoleto de Microservicios",
    slug: "articulo-obsoleto-microservicios",
    contenido: "<p>Este artículo ha sido archivado</p>",
    estado: "ARCHIVADA",
    categoria_id: "cat-1",
    plantilla_id: "tpl-1",
    revision_publicacion: 5,
    creada_en: "2026-01-10T10:00:00Z",
    actualizada_en: "2026-05-15T12:00:00Z",
  },
];

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(api1.listSites).mockResolvedValue({ items: mockSites });
  vi.mocked(api1.listCategories).mockResolvedValue({ items: mockCategories });
  vi.mocked(api1.listPublications).mockResolvedValue({ items: mockPublications });
  Object.defineProperty(window, "location", {
    writable: true,
    value: new URL("http://localhost:4321/panel/publicaciones/"),
  });
});

afterEach(() => {
  cleanup();
});

describe("PublicacionesManager", () => {
  it("renders publications list with all editorial states and metadata", async () => {
    render(<PublicacionesManager />);

    await waitFor(() => {
      expect(screen.getByText("Arquitectura Hexagonal con Astro y FastAPI")).toBeDefined();
      expect(screen.getByText("Guía Avanzada de Docker")).toBeDefined();
      expect(screen.getByText("Artículo Obsoleto de Microservicios")).toBeDefined();
    });

    expect(screen.getByText("Publicada")).toBeDefined();
    expect(screen.getByText("Borrador")).toBeDefined();
    expect(screen.getByText("Archivada")).toBeDefined();
  });

  it("filters publications by status filter (TODAS, BORRADOR, PUBLICADA, ARCHIVADA)", async () => {
    render(<PublicacionesManager />);

    await waitFor(() => {
      expect(screen.getByText("Arquitectura Hexagonal con Astro y FastAPI")).toBeDefined();
    });

    // Filtro a solo BORRADOR
    const draftFilterBtn = screen.getByRole("button", { name: /Borradores/i });
    fireEvent.click(draftFilterBtn);

    expect(screen.getByText("Guía Avanzada de Docker")).toBeDefined();
    expect(screen.queryByText("Arquitectura Hexagonal con Astro y FastAPI")).toBeNull();
    expect(screen.queryByText("Artículo Obsoleto de Microservicios")).toBeNull();

    // Filtro a solo ARCHIVADA
    const archivedFilterBtn = screen.getByRole("button", { name: /Archivadas/i });
    fireEvent.click(archivedFilterBtn);

    expect(screen.getByText("Artículo Obsoleto de Microservicios")).toBeDefined();
    expect(screen.queryByText("Guía Avanzada de Docker")).toBeNull();
    expect(screen.queryByText("Arquitectura Hexagonal con Astro y FastAPI")).toBeNull();
  });

  it("filters publications by category", async () => {
    render(<PublicacionesManager />);

    await waitFor(() => {
      expect(screen.getByText("Arquitectura Hexagonal con Astro y FastAPI")).toBeDefined();
    });

    const categorySelect = screen.getByLabelText(/Filtrar por categoría/i);
    fireEvent.change(categorySelect, { target: { value: "cat-2" } });

    expect(screen.getByText("Guía Avanzada de Docker")).toBeDefined();
    expect(screen.queryByText("Arquitectura Hexagonal con Astro y FastAPI")).toBeNull();
  });

  it("filters publications by search text query", async () => {
    render(<PublicacionesManager />);

    await waitFor(() => {
      expect(screen.getByText("Arquitectura Hexagonal con Astro y FastAPI")).toBeDefined();
    });

    const searchInput = screen.getByPlaceholderText(/Buscar por título o slug/i);
    fireEvent.change(searchInput, { target: { value: "Hexagonal" } });

    expect(screen.getByText("Arquitectura Hexagonal con Astro y FastAPI")).toBeDefined();
    expect(screen.queryByText("Guía Avanzada de Docker")).toBeNull();
    expect(screen.queryByText("Artículo Obsoleto de Microservicios")).toBeNull();
  });

  it("enforces terminal state rule for ARCHIVADA: only read-only view button is rendered", async () => {
    render(<PublicacionesManager />);

    await waitFor(() => {
      expect(screen.getByText("Artículo Obsoleto de Microservicios")).toBeDefined();
    });

    const viewTerminalBtn = screen.getByTitle("Ver detalles (Estado terminal - Solo lectura)");
    expect(viewTerminalBtn).toBeDefined();

    // Verify there is an edit button for published pub-1
    expect(screen.getByTitle("Editar contenido (Slug protegido)")).toBeDefined();

    // Click view terminal details modal
    fireEvent.click(viewTerminalBtn);
    expect(screen.getByText(/Publicación Archivada:/i)).toBeDefined();
    expect(screen.getByText(/Este artículo se encuentra en su estado final/i)).toBeDefined();
  });

  it("disables publication creation when site has editorial disabled (Landing Profesional)", async () => {
    render(<PublicacionesManager />);

    await waitFor(() => {
      expect(screen.getByText("BlogDev")).toBeDefined();
    });

    const landingTab = screen.getByRole("tab", { name: /Landing Profesional/i });
    fireEvent.click(landingTab);

    await waitFor(() => {
      expect(screen.getByText(/Editorial inactivo en Landing Profesional/i)).toBeDefined();
    });

    const createBtn = screen.getByRole("button", { name: /Nueva publicación/i });
    expect(createBtn.getAttribute("disabled")).not.toBeNull();
  });

  it("creates a new publication through API 1 and handles response", async () => {
    const newPub: api1.Publicacion = {
      publicacion_id: "pub-new-123",
      sitio_id: "site-1",
      titulo: "Nueva Publicación Creada",
      slug: "nueva-publicacion-creada",
      contenido: "<p>Nuevo contenido auditado</p>",
      estado: "BORRADOR",
      categoria_id: "cat-1",
      plantilla_id: "tpl-1",
      revision_publicacion: 1,
      creada_en: "2026-11-17T20:00:00Z",
      actualizada_en: "2026-11-17T20:00:00Z",
    };
    vi.mocked(api1.createPublication).mockResolvedValue(newPub);

    render(<PublicacionesManager />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Nueva publicación/i })).toBeDefined();
    });

    fireEvent.click(screen.getByRole("button", { name: /Nueva publicación/i }));

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /Nueva publicación/i })).toBeDefined();
    });

    const titleInput = screen.getByLabelText(/^Título/i);
    fireEvent.change(titleInput, { target: { value: "Nueva Publicación Creada" } });

    const submitBtn = screen.getByRole("button", { name: /Guardar borrador/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(api1.createPublication).toHaveBeenCalledWith(
        expect.objectContaining({
          sitio_id: "site-1",
          titulo: "Nueva Publicación Creada",
          slug: "nueva-publicacion-creada",
        })
      );
    });
  });

  it("opens archive modal for published article and archives it successfully", async () => {
    const archivedPub: api1.PublicacionMutationResponse = {
      publicacion: {
        ...mockPublications[0],
        estado: "ARCHIVADA",
        revision_publicacion: 4,
      },
      revision_sitio: 6,
    };
    vi.mocked(api1.archivePublication).mockResolvedValue(archivedPub);

    render(<PublicacionesManager />);

    await waitFor(() => {
      expect(screen.getByText("Arquitectura Hexagonal con Astro y FastAPI")).toBeDefined();
    });

    const archiveBtn = screen.getByTitle("Archivar definitivamente");
    fireEvent.click(archiveBtn);

    expect(screen.getByText(/Archivar publicación definitivamente/i)).toBeDefined();

    const confirmArchiveBtn = screen.getByRole("button", { name: /Sí, archivar permanentemente/i });
    fireEvent.click(confirmArchiveBtn);

    await waitFor(() => {
      expect(api1.archivePublication).toHaveBeenCalledWith("pub-1", 3);
    });
  });

  it("opens publish modal and confirms publication flow", async () => {
    const pubResponse: api1.PublicacionMutationResponse = {
      publicacion: {
        ...mockPublications[1],
        estado: "PUBLICADA",
        revision_publicacion: 2,
      },
      revision_sitio: 6,
    };
    vi.mocked(api1.publishPublication).mockResolvedValue(pubResponse);

    render(<PublicacionesManager />);

    await waitFor(() => {
      expect(screen.getByText("Guía Avanzada de Docker")).toBeDefined();
    });

    const publishBtn = screen.getByTitle("Publicar borrador");
    fireEvent.click(publishBtn);

    expect(screen.getByText(/¿Publicar este artículo en producción\?/i)).toBeDefined();

    const confirmPublishBtn = screen.getByRole("button", { name: /Confirmar y Publicar/i });
    fireEvent.click(confirmPublishBtn);

    await waitFor(() => {
      expect(api1.publishPublication).toHaveBeenCalledWith("pub-2", 1);
    });
  });
});
