/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SitiosManager } from "./SitiosManager";
import * as api1 from "../../lib/api1";

vi.mock("../../lib/api1", async () => {
  const actual = await vi.importActual<typeof import("../../lib/api1")>("../../lib/api1");
  return {
    ...actual,
    listSites: vi.fn(),
    getSite: vi.fn(),
  };
});

const mockSites: api1.Sitio[] = [
  {
    sitio_id: "site-uuid-1",
    nombre: "BlogDev",
    slug: "blogdev",
    url_publica: "https://blogdev-staging.vercel.app",
    descripcion: "Bitácora técnica de ingeniería de software y cloud.",
    editorial_habilitado: true,
    revision_actual: 14,
  },
  {
    sitio_id: "site-uuid-2",
    nombre: "Landing Profesional",
    slug: "landing",
    url_publica: "https://ivannadev.vercel.app",
    descripcion: "Portafolio profesional y carta de presentación.",
    editorial_habilitado: false,
    revision_actual: 3,
  },
];

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(api1.listSites).mockResolvedValue({ items: mockSites });
});

afterEach(() => {
  cleanup();
});

describe("SitiosManager Component & Site Architecture", () => {
  it("renders list of configured sites with real API 1 fields", async () => {
    render(<SitiosManager />);

    await waitFor(() => {
      expect(screen.getByText("BlogDev")).toBeDefined();
      expect(screen.getByText("Landing Profesional")).toBeDefined();
    });

    // Verify slugs and revisions
    expect(screen.getByText("/blogdev")).toBeDefined();
    expect(screen.getByText("/landing")).toBeDefined();
    expect(screen.getByText("v14")).toBeDefined();
    expect(screen.getByText("v3")).toBeDefined();

    // Verify public URLs
    expect(screen.getByText("https://blogdev-staging.vercel.app")).toBeDefined();
    expect(screen.getByText("https://ivannadev.vercel.app")).toBeDefined();

    // Verify UUIDs
    expect(screen.getByText("site-uuid-1")).toBeDefined();
    expect(screen.getByText("site-uuid-2")).toBeDefined();
  });

  it("differentiates clearly between BlogDev and Landing Profesional editorial states", async () => {
    render(<SitiosManager />);

    await waitFor(() => {
      expect(screen.getByText("BlogDev")).toBeDefined();
    });

    // BlogDev has editorial enabled
    expect(screen.getByText("Editorial Habilitada")).toBeDefined();

    // Landing has editorial disabled, but clearly labeled as static portfolio, NOT inactive
    expect(screen.getByText("Sitio Estático • Edición Deshabilitada")).toBeDefined();

    // Verify module availability badges
    expect(screen.getByText("Sin gestión editorial")).toBeDefined();
  });

  it("opens site detail modal when clicking 'Ver detalles del sitio'", async () => {
    render(<SitiosManager />);

    await waitFor(() => {
      expect(screen.getAllByRole("button", { name: /ver detalles del sitio/i })).toHaveLength(2);
    });

    const detailButtons = screen.getAllByRole("button", { name: /ver detalles del sitio/i });
    fireEvent.click(detailButtons[0]!);

    await waitFor(() => {
      expect(screen.getByRole("dialog")).toBeDefined();
      expect(screen.getByRole("heading", { level: 2, name: "BlogDev" })).toBeDefined();
      expect(screen.getByText(/Configuración y Metadatos \(API 1\)/i)).toBeDefined();
    });
  });

  it("explains editorial model and business rules in detail modal for BlogDev", async () => {
    render(<SitiosManager />);

    await waitFor(() => {
      expect(screen.getAllByRole("button", { name: /ver detalles del sitio/i })).toHaveLength(2);
    });

    const detailButtons = screen.getAllByRole("button", { name: /ver detalles del sitio/i });
    fireEvent.click(detailButtons[0]!); // Click BlogDev

    await waitFor(() => {
      const dialog = screen.getByRole("dialog");
      expect(within(dialog).getByText(/Gestión Editorial Habilitada \(BlogDev\)/i)).toBeDefined();
      expect(
        within(dialog).getByText(/Este sitio permite administrar publicaciones, borradores y categorías/i)
      ).toBeDefined();
      expect(within(dialog).getByText("Publicaciones")).toBeDefined();
      expect(within(dialog).getByText("Borradores")).toBeDefined();
      expect(within(dialog).getByText("Categorías")).toBeDefined();
    });
  });

  it("explains static model without confusing with inactive status for Landing Profesional", async () => {
    render(<SitiosManager />);

    await waitFor(() => {
      expect(screen.getAllByRole("button", { name: /ver detalles del sitio/i })).toHaveLength(2);
    });

    const detailButtons = screen.getAllByRole("button", { name: /ver detalles del sitio/i });
    fireEvent.click(detailButtons[1]!); // Click Landing

    await waitFor(() => {
      const dialog = screen.getByRole("dialog");
      expect(
        within(dialog).getByText(/Edición Editorial Deshabilitada \(Landing Profesional\)/i)
      ).toBeDefined();
      expect(
        within(dialog).getByText(/no significa/i)
      ).toBeDefined();
      expect(
        within(dialog).getByText(/Los módulos editoriales.*están deshabilitados para este sitio/i)
      ).toBeDefined();
    });
  });

  it("clarifies that API 1 operates in read-only mode for sites", async () => {
    render(<SitiosManager />);

    await waitFor(() => {
      expect(screen.getAllByRole("button", { name: /ver detalles del sitio/i })).toHaveLength(2);
    });

    const detailButtons = screen.getAllByRole("button", { name: /ver detalles del sitio/i });
    fireEvent.click(detailButtons[0]!);

    await waitFor(() => {
      const dialog = screen.getByRole("dialog");
      expect(
        within(dialog).getByText(/Operaciones Permitidas por API 1 \(Modo Solo Consulta\)/i)
      ).toBeDefined();
      expect(
        within(dialog).getByText(/No existen endpoints para crear sitios.*editar configuración/i)
      ).toBeDefined();
    });
  });

  it("copies site UUID to clipboard when clicking copy button", async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      writable: true,
      value: { writeText: writeTextMock },
    });

    render(<SitiosManager />);

    await waitFor(() => {
      expect(screen.getByText("BlogDev")).toBeDefined();
    });

    const copyBtn = screen.getByRole("button", { name: /copiar id de blogdev/i });
    fireEvent.click(copyBtn);

    expect(writeTextMock).toHaveBeenCalledWith("site-uuid-1");
    await waitFor(() => {
      expect(screen.getByText("✓ Copiado")).toBeDefined();
    });
  });

  it("activates local preview demo mode seamlessly when backend connection fails", async () => {
    vi.mocked(api1.listSites).mockRejectedValue(
      new api1.ApiError(0, "CONEXION_NO_DISPONIBLE", "Backend detenido")
    );

    render(<SitiosManager />);

    await waitFor(() => {
      expect(screen.getByText(/Modo de demostración local activo/i)).toBeDefined();
      expect(screen.getByText("BlogDev")).toBeDefined();
      expect(screen.getByText("Landing Profesional")).toBeDefined();
    });
  });

  it("handles empty sites list gracefully", async () => {
    vi.mocked(api1.listSites).mockResolvedValue({ items: [] });

    render(<SitiosManager />);

    await waitFor(() => {
      expect(screen.getByText(/No se encontraron sitios registrados en el sistema/i)).toBeDefined();
    });
  });
});
