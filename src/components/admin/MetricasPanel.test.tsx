/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MetricasPanel } from "./MetricasPanel";
import * as api1 from "../../lib/api1";

vi.mock("../../lib/api1", async () => {
  const actual = await vi.importActual<typeof import("../../lib/api1")>("../../lib/api1");
  return {
    ...actual,
    listSites: vi.fn(),
    fetchSiteMetrics: vi.fn(),
    triggerSyncMetrics: vi.fn(),
  };
});

const mockSites: api1.Sitio[] = [
  {
    sitio_id: "d3b07384-d113-4b6e-9024-5d8f92b77a01",
    nombre: "BlogDev",
    slug: "blogdev",
    editorial_habilitado: true,
    revision_actual: 14,
  },
  {
    sitio_id: "e4c18495-e224-4c7f-a135-6e9f03c88b02",
    nombre: "Landing Profesional",
    slug: "landing-profesional",
    editorial_habilitado: false,
    revision_actual: 2,
  },
];

const mockMetricsBlogDev: api1.DailyMetric[] = [
  {
    metric_date: "2026-11-16",
    source: "ga4",
    users: 210,
    sessions: 245,
    page_views: 450,
  },
  {
    metric_date: "2026-11-16",
    source: "search_console",
    clicks: 42,
    impressions: 890,
    click_through_rate: 0.047,
    average_position: 8.4,
  },
  {
    metric_date: "2026-11-17",
    source: "ga4",
    users: 235,
    sessions: 280,
    page_views: 520,
  },
  {
    metric_date: "2026-11-17",
    source: "search_console",
    clicks: 48,
    impressions: 950,
    click_through_rate: 0.05,
    average_position: 7.9,
  },
];

const mockMetricsLanding: api1.DailyMetric[] = [
  {
    metric_date: "2026-11-17",
    source: "ga4",
    users: 45,
    sessions: 52,
    page_views: 80,
  },
  {
    metric_date: "2026-11-17",
    source: "search_console",
    clicks: 12,
    impressions: 210,
    click_through_rate: 0.057,
    average_position: 12.1,
  },
];

beforeEach(() => {
  vi.clearAllMocks();
  window.history.replaceState({}, "", "/panel/metricas/");

  vi.mocked(api1.listSites).mockResolvedValue({ items: mockSites });
  vi.mocked(api1.fetchSiteMetrics).mockImplementation(async (sitioId: string) => {
    if (sitioId === mockSites[0].sitio_id) {
      return {
        sitio_id: sitioId,
        periodo_inicio: "2026-10-18T00:00:00Z",
        periodo_fin: "2026-11-17T23:59:59Z",
        metricas: mockMetricsBlogDev,
      };
    } else {
      return {
        sitio_id: sitioId,
        periodo_inicio: "2026-10-18T00:00:00Z",
        periodo_fin: "2026-11-17T23:59:59Z",
        metricas: mockMetricsLanding,
      };
    }
  });
});

afterEach(() => {
  cleanup();
});

describe("MetricasPanel Component Integration", () => {
  it("renders site selection and loads BlogDev metrics initially", async () => {
    render(<MetricasPanel />);

    await waitFor(() => {
      expect(api1.listSites).toHaveBeenCalled();
      expect(api1.fetchSiteMetrics).toHaveBeenCalledWith(
        mockSites[0].sitio_id,
        expect.any(String),
        expect.any(String)
      );
    });

    const select = screen.getByLabelText(/sitio seleccionado/i) as HTMLSelectElement;
    expect(select.value).toBe(mockSites[0].sitio_id);
    expect(screen.getByRole("option", { name: "BlogDev" })).toBeDefined();
    expect(screen.queryByRole("option", { name: /BlogDev \(BlogDev\)/i })).toBeNull();
    expect(screen.getAllByText("Datos Activos").length).toBe(2);
    expect(screen.getByText(/almacenados en MongoDB Atlas/i)).toBeDefined();

    // Verify GA4 KPIs: Views = 450 + 520 = 970, Users = 210 + 235 = 445, Sessions = 245 + 280 = 525
    await waitFor(() => {
      expect(screen.getAllByText("970").length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText("445").length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText("525").length).toBeGreaterThanOrEqual(1);
    });

    // Verify GSC KPIs: Clicks = 42 + 48 = 90, Impressions = 890 + 950 = 1840
    expect(screen.getAllByText("90").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("1,840").length).toBeGreaterThanOrEqual(1);
  });

  it("switches site to Landing Profesional and displays distinct metrics", async () => {
    render(<MetricasPanel />);

    await waitFor(() => {
      expect(screen.getByLabelText(/sitio seleccionado/i)).toBeDefined();
    });

    const select = screen.getByLabelText(/sitio seleccionado/i);
    fireEvent.change(select, { target: { value: mockSites[1].sitio_id } });

    await waitFor(() => {
      expect(api1.fetchSiteMetrics).toHaveBeenCalledWith(
        mockSites[1].sitio_id,
        expect.any(String),
        expect.any(String)
      );
    });

    // Landing metrics: views = 80, users = 45, sessions = 52, clicks = 12, impressions = 210
    await waitFor(() => {
      expect(screen.getAllByText("80").length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText("45").length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText("52").length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText("12").length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText("210").length).toBeGreaterThanOrEqual(1);
    });
  });

  it("handles time range changes (7 days, 30 days, 90 days)", async () => {
    render(<MetricasPanel />);

    await waitFor(() => {
      expect(api1.fetchSiteMetrics).toHaveBeenCalledTimes(1);
    });

    const btn7d = screen.getByRole("button", { name: "7 días" });
    fireEvent.click(btn7d);

    await waitFor(() => {
      expect(api1.fetchSiteMetrics).toHaveBeenCalledTimes(2);
    });

    const btn90d = screen.getByRole("button", { name: "90 días" });
    fireEvent.click(btn90d);

    await waitFor(() => {
      expect(api1.fetchSiteMetrics).toHaveBeenCalledTimes(3);
    });
  });

  it("triggers on-demand sync with API 1 and displays confirmation alert", async () => {
    vi.mocked(api1.triggerSyncMetrics).mockResolvedValueOnce({
      site_id: mockSites[0].sitio_id,
      start_date: "2026-10-18T00:00:00Z",
      end_date: "2026-11-17T23:59:59Z",
      total_records: 4,
      details: [
        { source: "ga4", records_synced: 2, status: "OK", error: null },
        { source: "search_console", records_synced: 2, status: "OK", error: null },
      ],
    });

    render(<MetricasPanel />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /sincronizar con google/i })).toBeDefined();
    });

    const syncBtn = screen.getByRole("button", { name: /sincronizar con google/i });
    fireEvent.click(syncBtn);

    await waitFor(() => {
      expect(api1.triggerSyncMetrics).toHaveBeenCalledWith(mockSites[0].sitio_id, { source: "all" });
      expect(screen.getByText(/sincronización completada exitosamente/i)).toBeDefined();
      expect(screen.getByText(/se procesaron/i)).toBeDefined();
    });
  });

  it("filters detailed table records by source (Todas, Solo GA4, Solo Search Console)", async () => {
    render(<MetricasPanel />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /todas \(4\)/i })).toBeDefined();
    });

    // Filter by GA4
    const btnGa4 = screen.getByRole("button", { name: /solo ga4/i });
    fireEvent.click(btnGa4);

    await waitFor(() => {
      expect(screen.getAllByText("GA4").length).toBeGreaterThanOrEqual(1);
    });

    // Filter by Search Console
    const btnGsc = screen.getByRole("button", { name: /solo search console/i });
    fireEvent.click(btnGsc);

    await waitFor(() => {
      expect(screen.getAllByText("Search Console").length).toBeGreaterThanOrEqual(1);
    });
  });

  it("displays empty state notice when site has no metrics", async () => {
    vi.mocked(api1.fetchSiteMetrics).mockResolvedValue({
      sitio_id: mockSites[0].sitio_id,
      periodo_inicio: "2026-10-18T00:00:00Z",
      periodo_fin: "2026-11-17T23:59:59Z",
      metricas: [],
    });

    render(<MetricasPanel />);

    await waitFor(() => {
      expect(screen.getByText(/sin registros en el rango consultado/i)).toBeDefined();
      expect(screen.getByText(/no se han sincronizado eventos para este sitio/i)).toBeDefined();
    });
  });

  it("displays error message when sync conflicts (HTTP 409)", async () => {
    vi.mocked(api1.triggerSyncMetrics).mockRejectedValueOnce(
      new api1.ApiError(409, "CONFLICTO_SINCRONIZACION", "Ya existe una sincronización en curso para este sitio. Espera a que termine.")
    );

    render(<MetricasPanel />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /sincronizar con google/i })).toBeDefined();
    });

    fireEvent.click(screen.getByRole("button", { name: /sincronizar con google/i }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeDefined();
      expect(screen.getByText(/ya existe una sincronización en curso/i)).toBeDefined();
    });
  });

  it("displays error message when sync fails with HTTP 503 (API 3 unavailable)", async () => {
    vi.mocked(api1.triggerSyncMetrics).mockRejectedValueOnce(
      new api1.ApiError(503, "API3_NO_DISPONIBLE", "API 3 Service Unavailable")
    );

    render(<MetricasPanel />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /sincronizar con google/i })).toBeDefined();
    });

    fireEvent.click(screen.getByRole("button", { name: /sincronizar con google/i }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeDefined();
      expect(screen.getByText(/el servicio de analítica \(api 3\) no está disponible/i)).toBeDefined();
    });
  });

  it("falls back to local preview mode when API 1 is offline or unreachable (EC2 in standby)", async () => {
    vi.mocked(api1.listSites).mockRejectedValueOnce(new Error("Failed to fetch"));

    render(<MetricasPanel />);

    await waitFor(() => {
      expect(screen.getByText(/modo de demostración local activo/i)).toBeDefined();
      expect(screen.getByText(/la instancia backend en aws ec2 se encuentra en reposo/i)).toBeDefined();
    });

    // Local simulated preview metrics loaded for BlogDev
    await waitFor(() => {
      expect(screen.getByLabelText(/sitio seleccionado/i)).toBeDefined();
      expect(screen.getAllByText("Datos de demostración").length).toBe(2);
      expect(screen.getByText(/registros de ejemplo para previsualización local/i)).toBeDefined();
    });
  });

  it("selects BlogDev even when API 1 returns another site first in the list", async () => {
    const reversedSites: api1.Sitio[] = [
      {
        sitio_id: "e4c18495-e224-4c7f-a135-6e9f03c88b02",
        nombre: "Landing Profesional",
        slug: "landing-profesional",
        editorial_habilitado: false,
        revision_actual: 2,
      },
      {
        sitio_id: "d3b07384-d113-4b6e-9024-5d8f92b77a01",
        nombre: "BlogDev",
        slug: "blogdev",
        editorial_habilitado: true,
        revision_actual: 14,
      },
    ];

    vi.mocked(api1.listSites).mockResolvedValueOnce({ items: reversedSites });

    render(<MetricasPanel />);

    await waitFor(() => {
      expect(api1.listSites).toHaveBeenCalled();
      expect(api1.fetchSiteMetrics).toHaveBeenCalledWith(
        "d3b07384-d113-4b6e-9024-5d8f92b77a01",
        expect.any(String),
        expect.any(String)
      );
    });

    const select = screen.getByLabelText(/sitio seleccionado/i) as HTMLSelectElement;
    expect(select.value).toBe("d3b07384-d113-4b6e-9024-5d8f92b77a01");
  });
});
