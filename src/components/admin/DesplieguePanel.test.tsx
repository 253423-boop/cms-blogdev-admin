/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DesplieguePanel } from "./DesplieguePanel";
import * as api1 from "../../lib/api1";

vi.mock("../../lib/api1", async () => {
  const actual = await vi.importActual<typeof import("../../lib/api1")>("../../lib/api1");
  return {
    ...actual,
    listSites: vi.fn(),
    fetchActivities: vi.fn(),
    getConstruction: vi.fn(),
    getDeployment: vi.fn(),
    requestConstruction: vi.fn(),
    requestDeployment: vi.fn(),
  };
});

const mockSites: api1.Sitio[] = [
  {
    sitio_id: "d3b07384-d113-4b6e-9024-5d8f92b77a01",
    nombre: "BlogDev",
    slug: "blogdev",
    url_publica: "https://blogdev-staging.vercel.app",
    editorial_habilitado: true,
    revision_actual: 14,
  },
  {
    sitio_id: "e4c18495-e224-4c7f-a135-6e9f03c88b02",
    nombre: "Landing Profesional",
    slug: "landing",
    url_publica: "https://ivannadev.vercel.app",
    editorial_habilitado: false,
    revision_actual: 3,
  },
];

const mockActivitiesBlogDev: api1.ActividadItem[] = [
  {
    actividad_id: "act-bdev-1",
    sitio_id: mockSites[0].sitio_id,
    sitio_nombre: "BlogDev",
    usuario_email: "editor@blogdev.local",
    tipo_accion: "DESPLIEGUE_SOLICITADO",
    modulo: "DESPLIEGUE",
    recurso_id: "ord-bdev-14",
    recurso_nombre: "Despliegue rev. 14",
    estado_resultado: "EXITO",
    metadatos: { revision_sitio: 14, estado: "DESPLEGADA" },
    creado_en: "2026-11-16T18:30:00Z",
  },
  {
    actividad_id: "act-bdev-2",
    sitio_id: mockSites[0].sitio_id,
    sitio_nombre: "BlogDev",
    usuario_email: "editor@blogdev.local",
    tipo_accion: "CONSTRUCCION_SOLICITADA",
    modulo: "DESPLIEGUE",
    recurso_id: "sol-bdev-14",
    recurso_nombre: "Compilación rev. 14",
    estado_resultado: "EXITO",
    metadatos: { revision_sitio: 14, estado: "GENERADA" },
    creado_en: "2026-11-16T18:25:00Z",
  },
];

const mockActivitiesLanding: api1.ActividadItem[] = [
  {
    actividad_id: "act-land-1",
    sitio_id: mockSites[1].sitio_id,
    sitio_nombre: "Landing Profesional",
    usuario_email: "admin@blogdev.local",
    tipo_accion: "DESPLIEGUE_SOLICITADO",
    modulo: "DESPLIEGUE",
    recurso_id: "ord-land-3",
    recurso_nombre: "Despliegue rev. 3",
    estado_resultado: "EXITO",
    metadatos: { revision_sitio: 3, estado: "DESPLEGADA" },
    creado_en: "2026-11-10T14:15:00Z",
  },
];

const mockConstructionBlogDev: api1.SolicitudConstruccion = {
  solicitud_id: "sol-bdev-14",
  sitio_id: mockSites[0].sitio_id,
  revision_sitio: 14,
  estado: "GENERADA",
  artefacto_id: "art-bdev-v14-7f8a9b",
  checksum_artefacto: "a1b2c3d4e5f60718293a4b5c6d7e8f90123456789abcdef0123456789abcdef0",
  ultimo_error: null,
};

const mockDeploymentBlogDev: api1.OrdenDespliegue = {
  orden_id: "ord-bdev-14",
  solicitud_id: "sol-bdev-14",
  sitio_id: mockSites[0].sitio_id,
  revision_sitio: 14,
  estado: "DESPLEGADA",
  despliegue_externo_id: "dpl_6k7v8w9x0y1z_ready",
  destino_activado: "https://blogdev-staging.vercel.app",
  ultimo_error: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  window.history.replaceState({}, "", "/panel/despliegue/");

  vi.mocked(api1.listSites).mockResolvedValue({ items: mockSites });
  vi.mocked(api1.fetchActivities).mockImplementation(async (params) => {
    if (params?.sitio_id === mockSites[0].sitio_id) {
      return { items: mockActivitiesBlogDev, total: mockActivitiesBlogDev.length, limit: 30, offset: 0 };
    } else {
      return { items: mockActivitiesLanding, total: mockActivitiesLanding.length, limit: 30, offset: 0 };
    }
  });
  vi.mocked(api1.getDeployment).mockResolvedValue(mockDeploymentBlogDev);
  vi.mocked(api1.getConstruction).mockResolvedValue(mockConstructionBlogDev);
});

afterEach(() => {
  cleanup();
});

describe("DesplieguePanel Component Integration", () => {
  it("renders site selection and loads initial BlogDev deployment state", async () => {
    render(<DesplieguePanel />);

    await waitFor(() => {
      expect(api1.listSites).toHaveBeenCalled();
      expect(api1.fetchActivities).toHaveBeenCalledWith({
        sitio_id: mockSites[0].sitio_id,
        modulo: "DESPLIEGUE",
        limit: 30,
      });
    });

    const select = screen.getByLabelText(/sitio seleccionado/i) as HTMLSelectElement;
    expect(select.value).toBe(mockSites[0].sitio_id);
    expect(screen.getByRole("option", { name: "BlogDev" })).toBeDefined();

    // Verify revision badge and public URL
    expect(screen.getAllByText(/Rev\.\s*14/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole("link", { name: /ver en producción/i })).toBeDefined();

    // Verify pipeline stages
    await waitFor(() => {
      expect(screen.getAllByText("GENERADA").length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText("DESPLEGADA").length).toBeGreaterThanOrEqual(1);
    });
  });

  it("switches site to Landing Profesional and loads its distinct history", async () => {
    render(<DesplieguePanel />);

    await waitFor(() => {
      expect(screen.getByLabelText(/sitio seleccionado/i)).toBeDefined();
    });

    const select = screen.getByLabelText(/sitio seleccionado/i);
    fireEvent.change(select, { target: { value: mockSites[1].sitio_id } });

    await waitFor(() => {
      expect(api1.fetchActivities).toHaveBeenCalledWith({
        sitio_id: mockSites[1].sitio_id,
        modulo: "DESPLIEGUE",
        limit: 30,
      });
      expect(screen.getAllByText(/Rev\.\s*3/).length).toBeGreaterThanOrEqual(1);
    });
  });

  it("opens confirmation modal when clicking 'Ejecutar despliegue'", async () => {
    render(<DesplieguePanel />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /ejecutar despliegue/i })).toBeDefined();
    });

    const deployBtn = screen.getByRole("button", { name: /ejecutar despliegue/i });
    fireEvent.click(deployBtn);

    // Modal is opened
    expect(screen.getByRole("dialog")).toBeDefined();
    expect(screen.getByText(/confirmar despliegue de producción/i)).toBeDefined();
    expect(screen.getByText(/¿estás seguro de que deseas iniciar el despliegue del sitio/i)).toBeDefined();
  });

  it("cancels execution when clicking 'Cancelar' in confirmation modal", async () => {
    render(<DesplieguePanel />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /ejecutar despliegue/i })).toBeDefined();
    });

    fireEvent.click(screen.getByRole("button", { name: /ejecutar despliegue/i }));
    expect(screen.getByRole("dialog")).toBeDefined();

    const cancelBtn = screen.getByRole("button", { name: /cancelar/i });
    fireEvent.click(cancelBtn);

    // Modal closes without executing
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(api1.requestConstruction).not.toHaveBeenCalled();
    expect(api1.requestDeployment).not.toHaveBeenCalled();
  });

  it("triggers deployment pipeline when confirming execution", async () => {
    vi.mocked(api1.requestConstruction).mockResolvedValueOnce({
      solicitud_id: "new-sol-1",
      sitio_id: mockSites[0].sitio_id,
      revision_sitio: 14,
      estado: "GENERADA",
      artefacto_id: "art-new-1",
      checksum_artefacto: "1111222233334444555566667777888899990000111122223333444455556666",
    });

    vi.mocked(api1.requestDeployment).mockResolvedValueOnce({
      orden_id: "new-ord-1",
      solicitud_id: "new-sol-1",
      sitio_id: mockSites[0].sitio_id,
      revision_sitio: 14,
      estado: "DESPLEGADA",
      despliegue_externo_id: "dpl_vercel_new_1",
      destino_activado: "https://blogdev-staging.vercel.app",
    });

    render(<DesplieguePanel />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /ejecutar despliegue/i })).toBeDefined();
    });

    fireEvent.click(screen.getByRole("button", { name: /ejecutar despliegue/i }));

    const confirmBtn = screen.getByRole("button", { name: /confirmar y ejecutar/i });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(api1.requestConstruction).toHaveBeenCalledWith(mockSites[0].sitio_id, 14);
      expect(api1.requestDeployment).toHaveBeenCalledWith(mockSites[0].sitio_id, "new-sol-1", 14);
      expect(screen.getByText(/desplegado exitosamente en vercel/i)).toBeDefined();
    });
  });

  it("filters history by type (Todos, Solo Despliegues, Solo Compilaciones)", async () => {
    render(<DesplieguePanel />);

    await waitFor(() => {
      expect(screen.getByText("Todos (2)")).toBeDefined();
    });

    // Filter by Deployments
    const deployFilterBtn = screen.getByRole("button", { name: /solo despliegues/i });
    fireEvent.click(deployFilterBtn);

    await waitFor(() => {
      expect(screen.getByText("Despliegue Vercel")).toBeDefined();
      expect(screen.queryByText("Compilación SSG")).toBeNull();
    });

    // Filter by Builds
    const buildFilterBtn = screen.getByRole("button", { name: /solo compilaciones/i });
    fireEvent.click(buildFilterBtn);

    await waitFor(() => {
      expect(screen.getByText("Compilación SSG")).toBeDefined();
      expect(screen.queryByText("Despliegue Vercel")).toBeNull();
    });
  });

  it("renders empty history state when no deployment records exist", async () => {
    vi.mocked(api1.fetchActivities).mockResolvedValueOnce({
      items: [],
      total: 0,
      limit: 30,
      offset: 0,
    });

    render(<DesplieguePanel />);

    await waitFor(() => {
      expect(screen.getByText(/sin registros en el historial/i)).toBeDefined();
      expect(screen.getByText(/no se han registrado ejecuciones de despliegue/i)).toBeDefined();
    });
  });

  it("handles deployment conflict (HTTP 409) with informative message", async () => {
    vi.mocked(api1.requestConstruction).mockRejectedValueOnce(
      new api1.ApiError(409, "DESPLIEGUE_EN_CURSO", "Ya existe un despliegue en curso para este sitio.")
    );

    render(<DesplieguePanel />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /ejecutar despliegue/i })).toBeDefined();
    });

    fireEvent.click(screen.getByRole("button", { name: /ejecutar despliegue/i }));
    fireEvent.click(screen.getByRole("button", { name: /confirmar y ejecutar/i }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeDefined();
      expect(screen.getByText(/ya existe un despliegue en curso o la revisión indicada no está lista/i)).toBeDefined();
    });
  });

  it("handles session expiration (HTTP 401) gracefully", async () => {
    vi.mocked(api1.fetchActivities).mockRejectedValueOnce(
      new api1.ApiError(401, "NO_AUTENTICADO", "Sesión expirada.")
    );

    render(<DesplieguePanel />);

    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeDefined();
      expect(screen.getByText(/sesión expirada\. inicia sesión para supervisar el despliegue/i)).toBeDefined();
    });
  });

  it("falls back to local demo mode with scenario controls when offline", async () => {
    vi.mocked(api1.listSites).mockRejectedValueOnce(new Error("Network Error"));

    render(<DesplieguePanel />);

    await waitFor(() => {
      expect(screen.getByText(/modo de demostración local activo/i)).toBeDefined();
      expect(screen.getByText(/la instancia backend en aws ec2 se encuentra en reposo/i)).toBeDefined();
    });

    // Test scenario toggling in demo mode: Failed scenario
    const failBtn = screen.getByRole("button", { name: "Fallo" });
    fireEvent.click(failBtn);

    await waitFor(() => {
      expect(screen.getByText("FALLIDA")).toBeDefined();
      expect(screen.getByText(/error en compilación astro ssg/i)).toBeDefined();
    });

    // Empty scenario
    const emptyBtn = screen.getByRole("button", { name: "Vacío" });
    fireEvent.click(emptyBtn);

    await waitFor(() => {
      expect(screen.getByText(/sin registros en el historial/i)).toBeDefined();
    });
  });
});
