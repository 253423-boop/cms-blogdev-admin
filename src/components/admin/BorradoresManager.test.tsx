/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BorradoresManager } from "./BorradoresManager";
import * as api1 from "../../lib/api1";
import { sanitizeEditorialHtml, slugify, SLUG_REGEX } from "./editorial/editorial-shared";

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
    publicacion_id: "pub-draft-1",
    sitio_id: "site-1",
    titulo: "Borrador de Arquitectura",
    slug: "borrador-de-arquitectura",
    contenido: "<h2>Contenido preliminar</h2><p>Texto</p>",
    estado: "BORRADOR",
    categoria_id: "cat-1",
    plantilla_id: "tpl-1",
    revision_publicacion: 1,
    creada_en: "2026-11-16T10:00:00Z",
    actualizada_en: "2026-11-16T12:00:00Z",
  },
  {
    publicacion_id: "pub-draft-2",
    sitio_id: "site-1",
    titulo: "Guía de Docker",
    slug: "guia-de-docker",
    contenido: "<p>Borrador Docker</p>",
    estado: "BORRADOR",
    categoria_id: "cat-2",
    plantilla_id: "tpl-1",
    revision_publicacion: 2,
    creada_en: "2026-11-16T11:00:00Z",
    actualizada_en: "2026-11-16T13:00:00Z",
  },
  {
    publicacion_id: "pub-published-1",
    sitio_id: "site-1",
    titulo: "Artículo Ya Publicado",
    slug: "articulo-ya-publicado",
    contenido: "<p>Publicado</p>",
    estado: "PUBLICADA",
    categoria_id: "cat-1",
    plantilla_id: "tpl-1",
    revision_publicacion: 3,
    creada_en: "2026-11-10T10:00:00Z",
    actualizada_en: "2026-11-15T12:00:00Z",
  },
];

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(api1.listSites).mockResolvedValue({ items: mockSites });
  vi.mocked(api1.listCategories).mockResolvedValue({ items: mockCategories });
  vi.mocked(api1.listPublications).mockResolvedValue({ items: mockPublications });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("BorradoresManager & Editorial Shared Logic", () => {
  it("sanitizes HTML strictly allowing only authorized tags and safe protocols", () => {
    const maliciousHtml = '<p>Texto <script>alert("xss")</script><a href="javascript:alert(1)">link malicioso</a><a href="https://example.com" title="Seguro">link seguro</a></p>';
    const cleaned = sanitizeEditorialHtml(maliciousHtml);

    expect(cleaned).not.toContain("<script>");
    expect(cleaned).not.toContain("alert");
    expect(cleaned).not.toContain('href="javascript:');
    expect(cleaned).toContain('href="https://example.com"');
    expect(cleaned).toContain('title="Seguro"');
    expect(cleaned).toContain("<p>");
  });

  it("validates slug structure and slugification helper", () => {
    expect(slugify("¿Cómo optimizar Astro SSG en 2026?")).toBe("como-optimizar-astro-ssg-en-2026");
    expect(SLUG_REGEX.test("como-optimizar-astro-ssg-en-2026")).toBe(true);
    expect(SLUG_REGEX.test("slug_invalido_con_guion_bajo")).toBe(false);
    expect(SLUG_REGEX.test("-slug-con-guion-inicial")).toBe(false);
  });

  it("renders only publications in BORRADOR state and filters out published ones", async () => {
    render(<BorradoresManager />);

    await waitFor(() => {
      expect(screen.getByText("Borrador de Arquitectura")).toBeDefined();
      expect(screen.getByText("Guía de Docker")).toBeDefined();
    });

    // The published article MUST NOT appear in Borradores
    expect(screen.queryByText("Artículo Ya Publicado")).toBeNull();
  });

  it("filters drafts by title search query", async () => {
    render(<BorradoresManager />);

    await waitFor(() => {
      expect(screen.getByText("Borrador de Arquitectura")).toBeDefined();
      expect(screen.getByText("Guía de Docker")).toBeDefined();
    });

    const searchInput = screen.getByPlaceholderText("Buscar borrador por título o slug...");
    fireEvent.change(searchInput, { target: { value: "Docker" } });

    await waitFor(() => {
      expect(screen.queryByText("Borrador de Arquitectura")).toBeNull();
      expect(screen.getByText("Guía de Docker")).toBeDefined();
    });
  });

  it("filters drafts by category selection", async () => {
    render(<BorradoresManager />);

    await waitFor(() => {
      expect(screen.getByText("Borrador de Arquitectura")).toBeDefined();
      expect(screen.getByText("Guía de Docker")).toBeDefined();
    });

    const select = screen.getByLabelText("Filtrar por categoría");
    fireEvent.change(select, { target: { value: "cat-1" } });

    await waitFor(() => {
      expect(screen.getByText("Borrador de Arquitectura")).toBeDefined();
      expect(screen.queryByText("Guía de Docker")).toBeNull();
    });
  });

  it("disables draft creation button when a site has editorial disabled", async () => {
    render(<BorradoresManager />);

    await waitFor(() => {
      expect(screen.getByText("BlogDev")).toBeDefined();
    });

    const landingTab = screen.getByText("Landing Profesional");
    fireEvent.click(landingTab);

    await waitFor(() => {
      const newBtn = screen.getByRole("button", { name: /Nuevo borrador/i });
      expect(newBtn.hasAttribute("disabled")).toBe(true);
      expect(screen.getByText(/Editorial inactivo en Landing Profesional/i)).toBeDefined();
    });
  });

  it("triggers publication creation via API 1 POST endpoint", async () => {
    vi.mocked(api1.createPublication).mockResolvedValue({
      publicacion_id: "pub-new-1",
      sitio_id: "site-1",
      titulo: "Nuevo borrador creado",
      slug: "nuevo-borrador-creado",
      contenido: "<p>Texto nuevo</p>",
      estado: "BORRADOR",
      categoria_id: "cat-1",
      plantilla_id: "tpl-1",
      revision_publicacion: 1,
      creada_en: "2026-11-17T12:00:00Z",
      actualizada_en: "2026-11-17T12:00:00Z",
    });

    render(<BorradoresManager />);

    await waitFor(() => {
      expect(screen.getByText("Borrador de Arquitectura")).toBeDefined();
    });

    fireEvent.click(screen.getByRole("button", { name: /Nuevo borrador/i }));

    await waitFor(() => {
      expect(screen.getByText("Redactar nuevo borrador")).toBeDefined();
    });

    const titleInput = screen.getByLabelText(/Título de la publicación/i);
    fireEvent.change(titleInput, { target: { value: "Nuevo borrador creado" } });

    const submitBtn = screen.getByRole("button", { name: "Crear Borrador" });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(api1.createPublication).toHaveBeenCalledWith(
        expect.objectContaining({
          sitio_id: "site-1",
          titulo: "Nuevo borrador creado",
          slug: "nuevo-borrador-creado",
        })
      );
    });
  });

  it("opens publish checklist modal and invokes publishPublication with revision", async () => {
    vi.mocked(api1.publishPublication).mockResolvedValue({
      publicacion: {
        publicacion_id: "pub-draft-1",
        sitio_id: "site-1",
        titulo: "Borrador de Arquitectura",
        slug: "borrador-de-arquitectura",
        contenido: "<h2>Contenido preliminar</h2><p>Texto</p>",
        estado: "PUBLICADA",
        categoria_id: "cat-1",
        plantilla_id: "tpl-1",
        revision_publicacion: 2,
        creada_en: "2026-11-16T10:00:00Z",
        actualizada_en: "2026-11-17T12:00:00Z",
      },
      revision_sitio: 6,
    });

    render(<BorradoresManager />);

    await waitFor(() => {
      expect(screen.getByText("Borrador de Arquitectura")).toBeDefined();
    });

    const publishButtons = screen.getAllByTitle("Publicar en producción");
    fireEvent.click(publishButtons[0]!);

    await waitFor(() => {
      expect(screen.getByText("¿Publicar este artículo en producción?")).toBeDefined();
    });

    const confirmBtn = screen.getByRole("button", { name: "Confirmar y Publicar" });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(api1.publishPublication).toHaveBeenCalledWith("pub-draft-1", 1);
    });
  });
});
