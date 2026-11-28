/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PlantillaManager } from "./PlantillaManager";
import * as api1 from "../../lib/api1";

vi.mock("../../lib/api1", async () => {
  const actual = await vi.importActual<typeof import("../../lib/api1")>("../../lib/api1");
  return {
    ...actual,
    getStandardTemplate: vi.fn(),
    updateStandardTemplate: vi.fn(),
    listSites: vi.fn(),
    listPublications: vi.fn(),
  };
});

const mockTemplate: api1.Plantilla = {
  plantilla_id: "tpl-uuid-1",
  nombre: "Estándar",
  estructura: {
    secciones: ["titulo", "contenido"],
    tema: {
      color_principal: "#4A234C",
      ancho_contenido_px: 760,
    },
  },
  revision_plantilla: 3,
};

const mockSites: api1.Sitio[] = [
  {
    sitio_id: "site-uuid-1",
    nombre: "BlogDev",
    slug: "blogdev",
    editorial_habilitado: true,
    revision_actual: 14,
  },
];

const mockPublications: api1.Publicacion[] = [
  {
    publicacion_id: "pub-1",
    sitio_id: "site-uuid-1",
    titulo: "Post 1",
    slug: "post-1",
    contenido: "<p>Hola</p>",
    estado: "PUBLICADA",
    plantilla_id: "tpl-uuid-1",
    revision_publicacion: 2,
    creada_en: "2026-11-15T10:00:00Z",
    actualizada_en: "2026-11-16T12:00:00Z",
  },
  {
    publicacion_id: "pub-2",
    sitio_id: "site-uuid-1",
    titulo: "Post 2",
    slug: "post-2",
    contenido: "<p>Mundo</p>",
    estado: "BORRADOR",
    plantilla_id: "tpl-uuid-1",
    revision_publicacion: 1,
    creada_en: "2026-11-16T10:00:00Z",
    actualizada_en: "2026-11-16T12:00:00Z",
  },
];

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(api1.getStandardTemplate).mockResolvedValue(mockTemplate);
  vi.mocked(api1.listSites).mockResolvedValue({ items: mockSites });
  vi.mocked(api1.listPublications).mockResolvedValue({ items: mockPublications });
});

afterEach(() => {
  cleanup();
});

describe("PlantillaManager Component & Standard Template Architecture", () => {
  it("renders the unique standard template with real API 1 fields", async () => {
    render(<PlantillaManager />);

    await waitFor(() => {
      expect(screen.getByText("Plantilla Estándar")).toBeDefined();
      expect(screen.getByText("Plantilla Única del Sistema")).toBeDefined();
    });

    // Verify metadata
    expect(screen.getByText("tpl-uuid-1")).toBeDefined();
    expect(screen.getAllByText("v3").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("[titulo, contenido]")).toBeDefined();

    // Verify associated publication count (N:1 relationship)
    expect(screen.getByText("2 publicaciones vinculadas")).toBeDefined();

    // Verify theme controls
    const colorInput = screen.getByPlaceholderText("#4A234C") as HTMLInputElement;
    expect(colorInput.value).toBe("#4A234C");

    const widthInput = screen.getByLabelText(/ancho máximo de contenido/i) as HTMLInputElement;
    expect(widthInput.value).toBe("760");
  });

  it("updates color using preset buttons and activates dirty state", async () => {
    render(<PlantillaManager />);

    await waitFor(() => {
      expect(screen.getByText("Plantilla Estándar")).toBeDefined();
    });

    const presetBtn = screen.getByRole("button", { name: /azul medianoche/i });
    fireEvent.click(presetBtn);

    const colorInput = screen.getByPlaceholderText("#4A234C") as HTMLInputElement;
    expect(colorInput.value).toBe("#1E3A8A");

    // Dirty state indicator
    expect(screen.getByText(/Cambios sin guardar/i)).toBeDefined();

    // Save button should be enabled
    const saveBtn = screen.getByRole("button", { name: /guardar cambios/i }) as HTMLButtonElement;
    expect(saveBtn.disabled).toBe(false);
  });

  it("validates color format strictly according to regex ^#[0-9A-Fa-f]{6}$", async () => {
    render(<PlantillaManager />);

    await waitFor(() => {
      expect(screen.getByText("Plantilla Estándar")).toBeDefined();
    });

    const colorInput = screen.getByPlaceholderText("#4A234C");
    fireEvent.change(colorInput, { target: { value: "invalido" } });

    expect(
      screen.getByText(/Formato requerido: hexadecimal de 6 dígitos con #/i)
    ).toBeDefined();

    const saveBtn = screen.getByRole("button", { name: /guardar cambios/i }) as HTMLButtonElement;
    expect(saveBtn.disabled).toBe(true);
  });

  it("submits PATCH /plantillas/estandar with expected revision and updates state", async () => {
    const updatedTemplate: api1.Plantilla = {
      ...mockTemplate,
      estructura: {
        secciones: ["titulo", "contenido"],
        tema: {
          color_principal: "#1E3A8A",
          ancho_contenido_px: 820,
        },
      },
      revision_plantilla: 4,
    };
    vi.mocked(api1.updateStandardTemplate).mockResolvedValue({
      plantilla: updatedTemplate,
      revisiones_sitio_afectadas: [{ sitio_id: "site-uuid-1", revision_sitio: 15 }],
    });

    render(<PlantillaManager />);

    await waitFor(() => {
      expect(screen.getByText("Plantilla Estándar")).toBeDefined();
    });

    // Change color and width
    const colorInput = screen.getByPlaceholderText("#4A234C");
    fireEvent.change(colorInput, { target: { value: "#1E3A8A" } });

    const widthInput = screen.getByLabelText(/ancho máximo de contenido/i);
    fireEvent.change(widthInput, { target: { value: "820" } });

    const saveBtn = screen.getByRole("button", { name: /guardar cambios/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(api1.updateStandardTemplate).toHaveBeenCalledWith({
        revision_esperada: 3,
        estructura: {
          secciones: ["titulo", "contenido"],
          tema: {
            color_principal: "#1E3A8A",
            ancho_contenido_px: 820,
          },
        },
      });
      expect(
        screen.getByText(/Plantilla Estándar actualizada exitosamente a la revisión v4/i)
      ).toBeDefined();
      expect(screen.getByText(/Rev. 15/i)).toBeDefined();
    });
  });

  it("handles HTTP 409 REVISION_OBSOLETA concurrency conflict gracefully", async () => {
    vi.mocked(api1.updateStandardTemplate).mockRejectedValue(
      new api1.ApiError(409, "REVISION_OBSOLETA", "La plantilla fue modificada por otra operacion.")
    );

    render(<PlantillaManager />);

    await waitFor(() => {
      expect(screen.getByText("Plantilla Estándar")).toBeDefined();
    });

    const presetBtn = screen.getByRole("button", { name: /verde salvia/i });
    fireEvent.click(presetBtn);

    const saveBtn = screen.getByRole("button", { name: /guardar cambios/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(
        screen.getByText(/Conflicto de concurrencia: la plantilla fue modificada por otro usuario/i)
      ).toBeDefined();
      expect(screen.getByRole("button", { name: /recargar datos/i })).toBeDefined();
    });
  });

  it("handles HTTP 409 DESPLIEGUE_EN_CURSO conflict gracefully", async () => {
    vi.mocked(api1.updateStandardTemplate).mockRejectedValue(
      new api1.ApiError(409, "DESPLIEGUE_EN_CURSO", "Despliegue en curso")
    );

    render(<PlantillaManager />);

    await waitFor(() => {
      expect(screen.getByText("Plantilla Estándar")).toBeDefined();
    });

    const presetBtn = screen.getByRole("button", { name: /verde salvia/i });
    fireEvent.click(presetBtn);

    const saveBtn = screen.getByRole("button", { name: /guardar cambios/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(
        screen.getByText(/No se puede modificar la plantilla mientras existe un despliegue en curso/i)
      ).toBeDefined();
    });
  });

  it("prompts discard confirmation dialog and restores values upon confirmation", async () => {
    render(<PlantillaManager />);

    await waitFor(() => {
      expect(screen.getByText("Plantilla Estándar")).toBeDefined();
    });

    const presetBtn = screen.getByRole("button", { name: /azul medianoche/i });
    fireEvent.click(presetBtn);

    const resetBtn = screen.getByRole("button", { name: /restablecer/i });
    fireEvent.click(resetBtn);

    await waitFor(() => {
      expect(screen.getByText("¿Descartar modificaciones?")).toBeDefined();
    });

    const confirmDiscardBtn = screen.getByRole("button", { name: "Descartar cambios" });
    fireEvent.click(confirmDiscardBtn);

    const colorInput = screen.getByPlaceholderText("#4A234C") as HTMLInputElement;
    expect(colorInput.value).toBe("#4A234C");
  });

  it("activates local preview demo mode seamlessly when backend connection fails", async () => {
    vi.mocked(api1.getStandardTemplate).mockRejectedValue(
      new api1.ApiError(0, "CONEXION_NO_DISPONIBLE", "Backend detenido")
    );

    render(<PlantillaManager />);

    await waitFor(() => {
      expect(screen.getByText(/Modo de demostración local activo/i)).toBeDefined();
      expect(screen.getByText("Plantilla Estándar")).toBeDefined();
    });
  });

  it("displays live layout reading preview reflecting selected width and color", async () => {
    render(<PlantillaManager />);

    await waitFor(() => {
      expect(screen.getByText(/Previsualización del Contenedor de Lectura/i)).toBeDefined();
    });

    expect(screen.getByText("max-width: 760px")).toBeDefined();
    expect(screen.getByText(/Hoy por fin entendí Jetpack Compose/i)).toBeDefined();
  });
});
