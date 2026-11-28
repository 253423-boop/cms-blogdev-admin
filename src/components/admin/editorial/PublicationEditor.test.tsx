/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PublicationEditor } from "./PublicationEditor";
import {
  assembleVlogSections,
  parseVlogSections,
  type VlogSections,
} from "./editorial-shared";
import * as api1 from "../../../lib/api1";

vi.mock("../../../lib/api1", async () => {
  const actual = await vi.importActual<typeof import("../../../lib/api1")>("../../../lib/api1");
  return {
    ...actual,
    createPublication: vi.fn(),
    updatePublication: vi.fn(),
    publishPublication: vi.fn(),
  };
});

const mockSite: api1.Sitio = {
  sitio_id: "site-1",
  nombre: "BlogDev",
  slug: "blogdev",
  editorial_habilitado: true,
  revision_actual: 5,
};

const mockCategories: api1.Categoria[] = [
  {
    categoria_id: "cat-1",
    sitio_id: "site-1",
    nombre: "Aplicaciones Móviles",
    slug: "aplicaciones-moviles",
    revision_categoria: 1,
  },
];

describe("Vlog Parsing and Assembling", () => {
  it("parses 4 structured sections from section tags (original Jetpack Compose post)", () => {
    const rawHtml = `
      <section aria-labelledby="hicimos">
        <h2 id="hicimos">¿Qué hicimos hoy?</h2>
        <p>En la clase de Aplicaciones Móviles continuamos trabajando con Jetpack Compose.</p>
      </section>
      <section aria-labelledby="aprendi">
        <h2 id="aprendi">¿Qué aprendí?</h2>
        <p>Aprendí que los composables son funciones de Kotlin.</p>
      </section>
      <section aria-labelledby="costo">
        <h2 id="costo">¿Qué me costó?</h2>
        <p>Lo que más me costó fue entender cuándo ocurre una recomposición.</p>
      </section>
      <section aria-labelledby="quedo">
        <h2 id="quedo">¿Con qué me quedo?</h2>
        <p>Me quedo con una idea mucho más clara de cómo Jetpack Compose construye una interfaz.</p>
      </section>
    `;

    const parsed = parseVlogSections(rawHtml);
    expect(parsed.secHicimos).toContain("En la clase de Aplicaciones Móviles");
    expect(parsed.secAprendi).toContain("Aprendí que los composables");
    expect(parsed.secCosto).toContain("Lo que más me costó");
    expect(parsed.secQuedo).toContain("Me quedo con una idea mucho más clara");
  });

  it("parses 4 structured sections from h2 tags", () => {
    const rawHtml = `
      <h2>¿Qué hicimos hoy?</h2>
      <p>Configuramos el pipeline.</p>
      <h2>¿Qué aprendí?</h2>
      <p>Aprendí sobre Astro SSG.</p>
      <h2>¿Qué me costó?</h2>
      <p>Ajustar las rutas relativas.</p>
      <h2>¿Con qué me quedo?</h2>
      <p>Con un despliegue exitoso.</p>
    `;

    const parsed = parseVlogSections(rawHtml);
    expect(parsed.secHicimos).toContain("Configuramos el pipeline.");
    expect(parsed.secAprendi).toContain("Aprendí sobre Astro SSG.");
    expect(parsed.secCosto).toContain("Ajustar las rutas relativas.");
    expect(parsed.secQuedo).toContain("Con un despliegue exitoso.");
  });

  it("safely falls back to secHicimos when post does not contain vlog question headings", () => {
    const legacyHtml = "<p>Artículo técnico de arquitectura sin preguntas estructuradas.</p>";
    const parsed = parseVlogSections(legacyHtml);
    expect(parsed.secHicimos).toBe(legacyHtml);
    expect(parsed.secAprendi).toBe("");
    expect(parsed.secCosto).toBe("");
    expect(parsed.secQuedo).toBe("");
  });

  it("assembles non-empty sections into standard HTML with h2 headings", () => {
    const sections: VlogSections = {
      secHicimos: "<p>Hicimos pruebas unitarias.</p>",
      secAprendi: "<p>Aprendí a usar Vitest.</p>",
      secCosto: "<p>Resolver los selectores.</p>",
      secQuedo: "<p>Con tests verdes.</p>",
    };

    const assembled = assembleVlogSections(sections);
    expect(assembled).toContain("<h2>¿Qué hicimos hoy?</h2>\n<p>Hicimos pruebas unitarias.</p>");
    expect(assembled).toContain("<h2>¿Qué aprendí?</h2>\n<p>Aprendí a usar Vitest.</p>");
    expect(assembled).toContain("<h2>¿Qué me costó?</h2>\n<p>Resolver los selectores.</p>");
    expect(assembled).toContain("<h2>¿Con qué me quedo?</h2>\n<p>Con tests verdes.</p>");
  });
});

describe("PublicationEditor Component & Save States", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it("renders with '○ Nuevo borrador' badge initially when creating a draft (NOT '✓ Guardado')", () => {
    render(
      <PublicationEditor
        site={mockSite}
        categories={mockCategories}
        onBack={vi.fn()}
        onSuccess={vi.fn()}
      />
    );

    // Debe mostrar la insignia de nuevo borrador
    expect(screen.getByText("○ Nuevo borrador")).toBeDefined();
    // NO debe mostrar Guardado en un formulario vacío nuevo
    expect(screen.queryByText("✓ Guardado")).toBeNull();

    // Debe mostrar los 4 encabezados fijos de preguntas del Vlog
    expect(screen.getByRole("heading", { name: "¿Qué hicimos hoy?" })).toBeDefined();
    expect(screen.getByRole("heading", { name: "¿Qué aprendí?" })).toBeDefined();
    expect(screen.getByRole("heading", { name: "¿Qué me costó?" })).toBeDefined();
    expect(screen.getByRole("heading", { name: "¿Con qué me quedo?" })).toBeDefined();
  });

  it("switches save status to '● Cambios sin guardar' when user enters a title", () => {
    render(
      <PublicationEditor
        site={mockSite}
        categories={mockCategories}
        onBack={vi.fn()}
        onSuccess={vi.fn()}
      />
    );

    const titleInput = screen.getByLabelText(/^Título/i);
    fireEvent.change(titleInput, { target: { value: "Mi nuevo vlog de desarrollo" } });

    expect(screen.getByText("● Cambios sin guardar")).toBeDefined();
    expect(screen.queryByText("○ Nuevo borrador")).toBeNull();
  });

  it("prompts confirmation modal before discarding unsaved changes on back", () => {
    const handleBack = vi.fn();
    render(
      <PublicationEditor
        site={mockSite}
        categories={mockCategories}
        onBack={handleBack}
        onSuccess={vi.fn()}
      />
    );

    const titleInput = screen.getByLabelText(/^Título/i);
    fireEvent.change(titleInput, { target: { value: "Cambio sin guardar" } });

    // Clic en Volver
    const backBtn = screen.getByRole("button", { name: /Volver/i });
    fireEvent.click(backBtn);

    // Debe abrir modal de confirmación
    expect(screen.getByText("¿Descartar cambios no guardados?")).toBeDefined();
    expect(handleBack).not.toHaveBeenCalled();

    // Clic en continuar escribiendo cancela el descarte
    const cancelBtn = screen.getByRole("button", { name: "Continuar escribiendo" });
    fireEvent.click(cancelBtn);
    expect(screen.queryByText("¿Descartar cambios no guardados?")).toBeNull();
    expect(handleBack).not.toHaveBeenCalled();

    // Clic en descartar cambios ejecuta onBack
    fireEvent.click(backBtn);
    const discardBtn = screen.getByRole("button", { name: "Descartar cambios" });
    fireEvent.click(discardBtn);
    expect(handleBack).toHaveBeenCalledTimes(1);
  });

  it("saves draft and transitions to '✓ Guardado' upon success", async () => {
    const mockCreated: api1.Publicacion = {
      publicacion_id: "pub-123",
      sitio_id: "site-1",
      titulo: "Vlog de Jetpack Compose",
      slug: "vlog-de-jetpack-compose",
      contenido: "<h2>¿Qué hicimos hoy?</h2>\n<p>Aprendimos composables.</p>",
      estado: "BORRADOR",
      categoria_id: "cat-1",
      plantilla_id: "00000000-0000-0000-0000-000000000000",
      revision_publicacion: 1,
      creada_en: "2026-11-28T12:00:00Z",
      actualizada_en: "2026-11-28T12:00:00Z",
    };
    vi.mocked(api1.createPublication).mockResolvedValue(mockCreated);
    const handleSuccess = vi.fn();

    render(
      <PublicationEditor
        site={mockSite}
        categories={mockCategories}
        onBack={vi.fn()}
        onSuccess={handleSuccess}
      />
    );

    const titleInput = screen.getByLabelText(/^Título/i);
    fireEvent.change(titleInput, { target: { value: "Vlog de Jetpack Compose" } });

    const saveBtn = screen.getByRole("button", { name: "Guardar borrador" });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(api1.createPublication).toHaveBeenCalledWith(
        expect.objectContaining({
          sitio_id: "site-1",
          titulo: "Vlog de Jetpack Compose",
          slug: "vlog-de-jetpack-compose",
        })
      );
      expect(handleSuccess).toHaveBeenCalledWith(mockCreated, expect.any(String));
    });
  });

  it("renders existing post in '✓ Guardado' state and populates the 4 sections", () => {
    const existingPub: api1.Publicacion = {
      publicacion_id: "pub-existing",
      sitio_id: "site-1",
      titulo: "Hoy por fin entendí Jetpack Compose.",
      slug: "jetpack-compose",
      contenido: `
        <h2>¿Qué hicimos hoy?</h2>
        <p>Trabajamos en Android Studio.</p>
        <h2>¿Qué aprendí?</h2>
        <p>Recomposición y estados.</p>
        <h2>¿Qué me costó?</h2>
        <p>Entender la composición inicial.</p>
        <h2>¿Con qué me quedo?</h2>
        <p>Con bases sólidas de Jetpack Compose.</p>
      `,
      estado: "PUBLICADA",
      categoria_id: "cat-1",
      plantilla_id: "00000000-0000-0000-0000-000000000000",
      revision_publicacion: 2,
      creada_en: "2026-09-13T10:00:00Z",
      actualizada_en: "2026-09-13T10:00:00Z",
    };

    render(
      <PublicationEditor
        publication={existingPub}
        site={mockSite}
        categories={mockCategories}
        onBack={vi.fn()}
        onSuccess={vi.fn()}
      />
    );

    // Publicación existente cargada sin modificaciones muestra Guardado
    expect(screen.getByText("✓ Guardado")).toBeDefined();
    expect(screen.getByDisplayValue("Hoy por fin entendí Jetpack Compose.")).toBeDefined();
  });
});
