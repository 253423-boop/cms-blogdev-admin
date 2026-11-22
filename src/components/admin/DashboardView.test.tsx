/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DashboardView, OFFICIAL_BLOGDEV_UUID } from "./DashboardView";
import * as api1 from "../../lib/api1";

vi.mock("../../lib/api1", async () => {
  const actual = await vi.importActual<typeof import("../../lib/api1")>("../../lib/api1");
  return {
    ...actual,
    getSession: vi.fn(),
    fetchActivities: vi.fn(),
    listSites: vi.fn(),
    listPublications: vi.fn(),
    listCategories: vi.fn(),
    fetchSiteMetrics: vi.fn(),
  };
});

const mockSession: api1.AdminSession = {
  usuario_id: "u-admin-1234",
  email: "ivanna.admin@cmsblogdev.mx",
  rol: "ADMINISTRADOR",
  vence_en: "2026-12-01T00:00:00Z",
};

const mockSites: api1.Sitio[] = [
  {
    sitio_id: OFFICIAL_BLOGDEV_UUID,
    nombre: "BlogDev",
    slug: "blogdev",
    url_publica: "https://cms-blogdev.vercel.app",
    descripcion: "Bitácora técnica de ingeniería de software.",
    editorial_habilitado: true,
    revision_actual: 1,
  },
  {
    sitio_id: "2220d9f4-0000-4000-8000-000000000002",
    nombre: "Landing Profesional",
    slug: "landing-profesional",
    url_publica: "https://ivanna.dev",
    descripcion: "Página de aterrizaje profesional.",
    editorial_habilitado: false,
    revision_actual: 0,
  },
];

const mockPublications: api1.Publicacion[] = [
  {
    publicacion_id: "pub-1",
    sitio_id: OFFICIAL_BLOGDEV_UUID,
    titulo: "Arquitectura Hexagonal en FastAPI",
    slug: "arquitectura-hexagonal-fastapi",
    contenido: "<p>Contenido publicado 1</p>",
    estado: "PUBLICADA",
    categoria_id: "cat-1",
    plantilla_id: "tpl-1",
    revision_publicacion: 1,
    creada_en: "2026-11-20T10:00:00Z",
    actualizada_en: "2026-11-20T10:00:00Z",
  },
  {
    publicacion_id: "pub-2",
    sitio_id: OFFICIAL_BLOGDEV_UUID,
    titulo: "Postgres Concurrencia y Aislamiento",
    slug: "postgres-concurrencia-aislamiento",
    contenido: "<p>Contenido publicado 2</p>",
    estado: "PUBLICADA",
    categoria_id: "cat-1",
    plantilla_id: "tpl-1",
    revision_publicacion: 1,
    creada_en: "2026-11-20T11:00:00Z",
    actualizada_en: "2026-11-20T11:00:00Z",
  },
  {
    publicacion_id: "pub-3",
    sitio_id: OFFICIAL_BLOGDEV_UUID,
    titulo: "Astro SSG en la Práctica",
    slug: "astro-ssg-practica",
    contenido: "<p>Contenido publicado 3</p>",
    estado: "PUBLICADA",
    categoria_id: "cat-2",
    plantilla_id: "tpl-1",
    revision_publicacion: 1,
    creada_en: "2026-11-20T12:00:00Z",
    actualizada_en: "2026-11-20T12:00:00Z",
  },
  {
    publicacion_id: "pub-4",
    sitio_id: OFFICIAL_BLOGDEV_UUID,
    titulo: "Docker Compose y Redes Aisladas",
    slug: "docker-compose-redes-aisladas",
    contenido: "<p>Contenido publicado 4</p>",
    estado: "PUBLICADA",
    categoria_id: "cat-2",
    plantilla_id: "tpl-1",
    revision_publicacion: 1,
    creada_en: "2026-11-20T13:00:00Z",
    actualizada_en: "2026-11-20T13:00:00Z",
  },
  {
    publicacion_id: "pub-5",
    sitio_id: OFFICIAL_BLOGDEV_UUID,
    titulo: "Borrador de Próxima Entrega",
    slug: "borrador-proxima-entrega",
    contenido: "<p>Idea preliminar</p>",
    estado: "BORRADOR",
    categoria_id: null,
    plantilla_id: "tpl-1",
    revision_publicacion: 1,
    creada_en: "2026-11-21T09:00:00Z",
    actualizada_en: "2026-11-21T09:00:00Z",
  },
];

const mockCategories: api1.Categoria[] = [
  {
    categoria_id: "cat-1",
    sitio_id: OFFICIAL_BLOGDEV_UUID,
    nombre: "Arquitectura",
    slug: "arquitectura",
    descripcion: "Patrones y diseño de software.",
    revision_categoria: 1,
  },
  {
    categoria_id: "cat-2",
    sitio_id: OFFICIAL_BLOGDEV_UUID,
    nombre: "DevOps & Cloud",
    slug: "devops-cloud",
    descripcion: "Infraestructura, contenedores y CI/CD.",
    revision_categoria: 1,
  },
];

const mockMetrics: api1.SiteMetricsResponse = {
  sitio_id: OFFICIAL_BLOGDEV_UUID,
  periodo_inicio: "2026-10-23T00:00:00Z",
  periodo_fin: "2026-11-22T00:00:00Z",
  metricas: [
    {
      metric_date: "2026-11-20",
      source: "ga4",
      page_views: 1250,
      users: 820,
    },
    {
      metric_date: "2026-11-21",
      source: "ga4",
      page_views: 2150,
      users: 1400,
    },
  ],
};

const mockActivities: api1.ActividadListResponse = {
  items: [
    {
      actividad_id: "act-1",
      sitio_id: OFFICIAL_BLOGDEV_UUID,
      tipo_accion: "PUBLICACION_CREADA",
      modulo: "PUBLICACION",
      usuario_email: "ivanna.admin@cmsblogdev.mx",
      recurso_id: "pub-1",
      estado_resultado: "EXITO",
      creado_en: "2026-11-20T10:00:00Z",
    },
    {
      actividad_id: "act-2",
      sitio_id: OFFICIAL_BLOGDEV_UUID,
      tipo_accion: "CATEGORIA_CREADA",
      modulo: "CATEGORIA",
      usuario_email: "ivanna.admin@cmsblogdev.mx",
      recurso_id: "cat-1",
      estado_resultado: "EXITO",
      creado_en: "2026-11-20T10:05:00Z",
    },
  ],
  total: 2,
  limit: 8,
  offset: 0,
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(api1.getSession).mockResolvedValue(mockSession);
  vi.mocked(api1.fetchActivities).mockResolvedValue(mockActivities);
  vi.mocked(api1.listSites).mockResolvedValue({ items: mockSites });
  vi.mocked(api1.listPublications).mockResolvedValue({ items: mockPublications });
  vi.mocked(api1.listCategories).mockResolvedValue({ items: mockCategories });
  vi.mocked(api1.fetchSiteMetrics).mockResolvedValue(mockMetrics);
});

afterEach(() => {
  cleanup();
});

describe("DashboardView Component & Real Data Integration", () => {
  it("renders real counts for publications, drafts and categories from API 1", async () => {
    render(<DashboardView initialDateString="22 de noviembre de 2026" />);

    // Esperar a que se resuelvan las consultas de API 1
    await waitFor(() => {
      // 4 publicaciones en estado PUBLICADA
      expect(screen.getByTestId("kpi-publicaciones-valor").textContent).toBe("4");
      // 1 publicación en estado BORRADOR
      expect(screen.getByTestId("kpi-borradores-valor").textContent).toBe("1");
      // 2 categorías
      expect(screen.getByTestId("kpi-categorias-valor").textContent).toBe("2");
    });

    // Validar etiquetas de estado al terminar la carga
    expect(screen.getByText("Artículos publicados")).toBeDefined();
    expect(screen.getByText("Flujo editorial")).toBeDefined();
    expect(screen.getByText("Taxonomía")).toBeDefined();

    // Validar visitas sumadas (1250 + 2150 = 3400)
    expect(screen.getByTestId("kpi-visitas-valor").textContent).toBe("3,400");
    expect(screen.getByText("GA4 + Search Console")).toBeDefined();

    // Verificar que las consultas se hicieron con el UUID oficial de BlogDev
    expect(api1.listPublications).toHaveBeenCalledWith(OFFICIAL_BLOGDEV_UUID);
    expect(api1.listCategories).toHaveBeenCalledWith(OFFICIAL_BLOGDEV_UUID);
    expect(api1.fetchSiteMetrics).toHaveBeenCalledWith(OFFICIAL_BLOGDEV_UUID);
  });

  it("handles loading state initially before API responses resolve", async () => {
    // Mantener promesas pendientes para inspeccionar estado de carga
    vi.mocked(api1.listSites).mockReturnValue(new Promise(() => {}));

    render(<DashboardView initialDateString="22 de noviembre de 2026" />);

    // Verificar que se muestran indicadores de carga
    expect(screen.getByTestId("kpi-publicaciones-valor").textContent).toBe("…");
    expect(screen.getByTestId("kpi-borradores-valor").textContent).toBe("…");
    expect(screen.getByTestId("kpi-categorias-valor").textContent).toBe("…");
    expect(screen.getByTestId("kpi-visitas-valor").textContent).toBe("…");
  });

  it("handles empty database states gracefully with zero counts and empty activity feed", async () => {
    vi.mocked(api1.listPublications).mockResolvedValue({ items: [] });
    vi.mocked(api1.listCategories).mockResolvedValue({ items: [] });
    vi.mocked(api1.fetchSiteMetrics).mockResolvedValue({
      sitio_id: OFFICIAL_BLOGDEV_UUID,
      periodo_inicio: "2026-10-23T00:00:00Z",
      periodo_fin: "2026-11-22T00:00:00Z",
      metricas: [],
    });
    vi.mocked(api1.fetchActivities).mockResolvedValue({ items: [], total: 0, limit: 8, offset: 0 });

    render(<DashboardView initialDateString="22 de noviembre de 2026" />);

    await waitFor(() => {
      expect(screen.getByTestId("kpi-publicaciones-valor").textContent).toBe("0");
      expect(screen.getByTestId("kpi-borradores-valor").textContent).toBe("0");
      expect(screen.getByTestId("kpi-categorias-valor").textContent).toBe("0");
      expect(screen.getByTestId("kpi-visitas-valor").textContent).toBe("0");
    });

    // Validar mensaje amigable de tabla vacía
    expect(screen.getByText("Todavía no hay actividad para mostrar")).toBeDefined();
    expect(screen.getByText("Auditoría en tiempo real activa")).toBeDefined();
  });

  it("handles backend errors and renders server at rest notice without mock numbers", async () => {
    vi.mocked(api1.listSites).mockRejectedValue(new Error("Failed to fetch"));
    vi.mocked(api1.fetchActivities).mockRejectedValue(new Error("Connection refused"));

    render(<DashboardView initialDateString="22 de noviembre de 2026" />);

    await waitFor(() => {
      // Los valores deben ser guiones ('—') y no números inventados
      expect(screen.getByTestId("kpi-publicaciones-valor").textContent).toBe("—");
      expect(screen.getByTestId("kpi-borradores-valor").textContent).toBe("—");
      expect(screen.getByTestId("kpi-categorias-valor").textContent).toBe("—");
      expect(screen.getByTestId("kpi-visitas-valor").textContent).toBe("—");
    });

    // Validar que el banner de contingencia está presente
    expect(
      screen.getByText(/El backend en AWS EC2 se encuentra en reposo/)
    ).toBeDefined();

    // Validar mensaje de error en la sección de actividad
    expect(
      screen.getByText(/Servidor en reposo. El historial de auditoría se sincronizará/)
    ).toBeDefined();
  });

  it("resolves dynamic active BlogDev site when multiple active sites exist", async () => {
    // Lista invertida: Landing primero, BlogDev segundo
    const invertedSites: api1.Sitio[] = [
      mockSites[1], // Landing Profesional
      mockSites[0], // BlogDev
    ];
    vi.mocked(api1.listSites).mockResolvedValue({ items: invertedSites });

    render(<DashboardView initialDateString="22 de noviembre de 2026" />);

    await waitFor(() => {
      expect(screen.getByTestId("kpi-publicaciones-valor").textContent).toBe("4");
    });

    // Debe resolver e invocar las APIs con el UUID de BlogDev, no de Landing
    expect(api1.listPublications).toHaveBeenCalledWith(OFFICIAL_BLOGDEV_UUID);
  });

  it("opens and closes deployment confirmation modal properly", async () => {
    render(<DashboardView initialDateString="22 de noviembre de 2026" />);

    const deployBtn = screen.getByRole("button", { name: /Ejecutar despliegue/i });
    fireEvent.click(deployBtn);

    // Modal abierto
    expect(screen.getByText("¿Ir al módulo de despliegue?")).toBeDefined();
    expect(
      screen.getByRole("link", { name: /Abrir panel de despliegue/i })
    ).toBeDefined();

    // Cancelar modal
    const cancelBtn = screen.getByRole("button", { name: /Cancelar/i });
    fireEvent.click(cancelBtn);

    await waitFor(() => {
      expect(screen.queryByText("¿Ir al módulo de despliegue?")).toBeNull();
    });
  });
});
