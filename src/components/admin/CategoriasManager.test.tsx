/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CategoriasManager } from "./CategoriasManager";
import * as api1 from "../../lib/api1";

vi.mock("../../lib/api1", async () => {
  const actual = await vi.importActual<typeof import("../../lib/api1")>("../../lib/api1");
  return {
    ...actual,
    listSites: vi.fn(),
    listCategories: vi.fn(),
    listPublications: vi.fn(),
    createCategory: vi.fn(),
    updateCategory: vi.fn(),
    deleteCategory: vi.fn(),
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
    nombre: "Astro & Frontend",
    slug: "astro-frontend",
    descripcion: "Desarrollo frontend moderno",
    revision_categoria: 2,
  },
  {
    categoria_id: "cat-2",
    sitio_id: "site-1",
    nombre: "Arquitectura Cloud",
    slug: "arquitectura-cloud",
    descripcion: "Contenedores e infraestructura",
    revision_categoria: 1,
  },
  {
    categoria_id: "cat-3",
    sitio_id: "site-1",
    nombre: "Seguridad Web",
    slug: "seguridad-web",
    descripcion: null,
    revision_categoria: 1,
  },
];

const mockPublications: api1.Publicacion[] = [
  {
    publicacion_id: "pub-1",
    sitio_id: "site-1",
    titulo: "Optimizando Astro",
    slug: "optimizando-astro",
    contenido: "<p>Astro SSG</p>",
    estado: "PUBLICADA",
    categoria_id: "cat-1",
    plantilla_id: "tpl-1",
    revision_publicacion: 3,
    creada_en: "2026-11-15T10:00:00Z",
    actualizada_en: "2026-11-16T12:00:00Z",
  },
  {
    publicacion_id: "pub-2",
    sitio_id: "site-1",
    titulo: "Borrador de Componentes",
    slug: "borrador-componentes",
    contenido: "<p>React islands</p>",
    estado: "BORRADOR",
    categoria_id: "cat-1",
    plantilla_id: "tpl-1",
    revision_publicacion: 1,
    creada_en: "2026-11-16T11:00:00Z",
    actualizada_en: "2026-11-16T13:00:00Z",
  },
  {
    publicacion_id: "pub-3",
    sitio_id: "site-1",
    titulo: "Docker en AWS",
    slug: "docker-aws",
    contenido: "<p>Despliegue</p>",
    estado: "PUBLICADA",
    categoria_id: "cat-2",
    plantilla_id: "tpl-1",
    revision_publicacion: 2,
    creada_en: "2026-11-10T10:00:00Z",
    actualizada_en: "2026-11-15T12:00:00Z",
  },
];

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(api1.listSites).mockResolvedValue({ items: mockSites });
  vi.mocked(api1.listCategories).mockResolvedValue({ items: mockCategories });
  vi.mocked(api1.listPublications).mockResolvedValue({ items: mockPublications });
  Object.defineProperty(window, "location", {
    writable: true,
    value: new URL("http://localhost:4321/panel/categorias/"),
  });
});

afterEach(() => {
  cleanup();
});

describe("CategoriasManager Component & Taxonomy Flows", () => {
  it("renders categories and calculates publication associations per category", async () => {
    render(<CategoriasManager />);

    await waitFor(() => {
      expect(screen.getByText("Astro & Frontend")).toBeDefined();
      expect(screen.getByText("Arquitectura Cloud")).toBeDefined();
      expect(screen.getByText("Seguridad Web")).toBeDefined();
    });

    // cat-1 has 2 publications (pub-1, pub-2)
    expect(screen.getByText("2 publicaciones")).toBeDefined();
    // cat-2 has 1 publication (pub-3)
    expect(screen.getByText("1 publicación")).toBeDefined();
    // cat-3 has 0 publications
    expect(screen.getByText("0 publicaciones")).toBeDefined();

    // Revisions
    expect(screen.getByText("v2")).toBeDefined();
  });

  it("filters categories live by search query", async () => {
    render(<CategoriasManager />);

    await waitFor(() => {
      expect(screen.getByText("Astro & Frontend")).toBeDefined();
    });

    const searchInput = screen.getByRole("searchbox", { name: /buscar categoría/i });
    fireEvent.change(searchInput, { target: { value: "cloud" } });

    expect(screen.getByText("Arquitectura Cloud")).toBeDefined();
    expect(screen.queryByText("Astro & Frontend")).toBeNull();
    expect(screen.queryByText("Seguridad Web")).toBeNull();
  });

  it("handles site switching and disables editorial actions on Landing Profesional", async () => {
    render(<CategoriasManager />);

    await waitFor(() => {
      expect(screen.getByText("Astro & Frontend")).toBeDefined();
    });

    const landingTab = screen.getByRole("tab", { name: /landing profesional/i });
    fireEvent.click(landingTab);

    await waitFor(() => {
      expect(
        screen.getByText(/El sitio «Landing Profesional» es un portafolio profesional estático/i)
      ).toBeDefined();
    });

    // "Nueva categoría" button must be disabled
    const newBtn = screen.getByRole("button", { name: /nueva categoría/i }) as HTMLButtonElement;
    expect(newBtn.disabled).toBe(true);
  });

  it("creates a category via API 1 POST endpoint with slug auto-generation", async () => {
    const newCategory: api1.Categoria = {
      categoria_id: "cat-new",
      sitio_id: "site-1",
      nombre: "Inteligencia Artificial",
      slug: "inteligencia-artificial",
      descripcion: "LLMs y modelos cognitivos",
      revision_categoria: 1,
    };
    vi.mocked(api1.createCategory).mockResolvedValue(newCategory);

    render(<CategoriasManager />);

    await waitFor(() => {
      expect(screen.getByText("Astro & Frontend")).toBeDefined();
    });

    const newBtn = screen.getByRole("button", { name: /nueva categoría/i });
    fireEvent.click(newBtn);

    const nameInput = screen.getByLabelText(/nombre de la categoría/i);
    fireEvent.change(nameInput, { target: { value: "Inteligencia Artificial" } });

    const slugInput = screen.getByLabelText(/slug url/i) as HTMLInputElement;
    expect(slugInput.value).toBe("inteligencia-artificial");

    const descInput = screen.getByLabelText(/descripción/i);
    fireEvent.change(descInput, { target: { value: "LLMs y modelos cognitivos" } });

    const submitBtn = screen.getByRole("button", { name: /crear categoría/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(api1.createCategory).toHaveBeenCalledWith({
        sitio_id: "site-1",
        nombre: "Inteligencia Artificial",
        slug: "inteligencia-artificial",
        descripcion: "LLMs y modelos cognitivos",
      });
      expect(
        screen.getByText(/Categoría «Inteligencia Artificial» creada exitosamente/i)
      ).toBeDefined();
    });
  });

  it("updates a category via API 1 PATCH endpoint respecting expected revision", async () => {
    const updatedCategory: api1.Categoria = {
      ...mockCategories[0],
      nombre: "Astro & Fullstack",
      slug: "astro-fullstack",
      revision_categoria: 3,
    };
    vi.mocked(api1.updateCategory).mockResolvedValue({
      categoria: updatedCategory,
      revision_sitio: 8,
    });

    render(<CategoriasManager />);

    await waitFor(() => {
      expect(screen.getByText("Astro & Frontend")).toBeDefined();
    });

    const editBtn = screen.getByRole("button", { name: /editar categoría astro & frontend/i });
    fireEvent.click(editBtn);

    expect(screen.getByText(/Editar: Astro & Frontend/i)).toBeDefined();
    expect(screen.getByText(/Revisión esperada:/i).textContent).toContain("v2");

    const nameInput = screen.getByLabelText(/nombre de la categoría/i);
    fireEvent.change(nameInput, { target: { value: "Astro & Fullstack" } });

    const slugInput = screen.getByLabelText(/slug url/i);
    fireEvent.change(slugInput, { target: { value: "astro-fullstack" } });

    const submitBtn = screen.getByRole("button", { name: /guardar cambios/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(api1.updateCategory).toHaveBeenCalledWith("cat-1", {
        revision_esperada: 2,
        nombre: "Astro & Fullstack",
        slug: "astro-fullstack",
        descripcion: "Desarrollo frontend moderno",
      });
      expect(
        screen.getByText(/Categoría «Astro & Fullstack» actualizada exitosamente/i)
      ).toBeDefined();
    });
  });

  it("handles 409 REVISION_OBSOLETA conflict with friendly reload instruction", async () => {
    vi.mocked(api1.updateCategory).mockRejectedValue(
      new api1.ApiError(409, "REVISION_OBSOLETA", "La categoría fue modificada por otra operación.")
    );

    render(<CategoriasManager />);

    await waitFor(() => {
      expect(screen.getByText("Astro & Frontend")).toBeDefined();
    });

    const editBtn = screen.getByRole("button", { name: /editar categoría astro & frontend/i });
    fireEvent.click(editBtn);

    const nameInput = screen.getByLabelText(/nombre de la categoría/i);
    fireEvent.change(nameInput, { target: { value: "Astro Concurrente" } });

    const submitBtn = screen.getByRole("button", { name: /guardar cambios/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(
        screen.getByText(/Conflicto de concurrencia: la categoría fue modificada por otro usuario/i)
      ).toBeDefined();
      expect(screen.getByRole("button", { name: /cerrar y recargar/i })).toBeDefined();
    });
  });

  it("blocks deletion when category has associated publications", async () => {
    render(<CategoriasManager />);

    await waitFor(() => {
      expect(screen.getByText("Astro & Frontend")).toBeDefined();
    });

    // cat-1 has 2 publications
    const deleteBtn = screen.getByRole("button", { name: /eliminar categoría astro & frontend/i });
    fireEvent.click(deleteBtn);

    expect(screen.getByText(/¿Eliminar categoría\?/i)).toBeDefined();
    expect(screen.getByText(/Bloqueo por integridad referencial/i)).toBeDefined();
    expect(screen.getByText(/publicación\(es\)/i)).toBeDefined();

    const confirmDeleteBtn = screen.getByRole("button", { name: /eliminar definitivamente/i }) as HTMLButtonElement;
    expect(confirmDeleteBtn.disabled).toBe(true);
  });

  it("executes category deletion via DELETE endpoint when 0 publications associated", async () => {
    vi.mocked(api1.deleteCategory).mockResolvedValue(undefined);

    render(<CategoriasManager />);

    await waitFor(() => {
      expect(screen.getByText("Seguridad Web")).toBeDefined();
    });

    // cat-3 has 0 publications
    const deleteBtn = screen.getByRole("button", { name: /eliminar categoría seguridad web/i });
    fireEvent.click(deleteBtn);

    expect(screen.getByText(/¿Eliminar categoría\?/i)).toBeDefined();
    expect(
      screen.getByText(/Esta categoría no tiene publicaciones asociadas/i)
    ).toBeDefined();

    const confirmDeleteBtn = screen.getByRole("button", { name: /eliminar definitivamente/i }) as HTMLButtonElement;
    expect(confirmDeleteBtn.disabled).toBe(false);
    fireEvent.click(confirmDeleteBtn);

    await waitFor(() => {
      expect(api1.deleteCategory).toHaveBeenCalledWith("cat-3", 1);
      expect(
        screen.getByText(/Categoría «Seguridad Web» eliminada permanentemente/i)
      ).toBeDefined();
    });
  });

  it("activates local preview demo mode seamlessly when backend connection fails", async () => {
    vi.mocked(api1.listSites).mockRejectedValue(
      new api1.ApiError(0, "CONEXION_NO_DISPONIBLE", "Backend detenido")
    );

    render(<CategoriasManager />);

    await waitFor(() => {
      expect(screen.getByText(/Modo de demostración local activo/i)).toBeDefined();
      expect(screen.getByText("Astro & Frontend")).toBeDefined();
      expect(screen.getByText("Arquitectura Cloud")).toBeDefined();
    });
  });
});
