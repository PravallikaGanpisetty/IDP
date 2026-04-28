import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";

export interface MapPoint {
  lat: number;
  lng: number;
  severity?: number;
  label?: string;
}
export interface MapCluster {
  lat: number;
  lng: number;
  count: number;
  label: string;
  risk: "Low" | "Moderate" | "High" | "Critical";
}

interface AccidentMapProps {
  points?: MapPoint[];
  clusters?: MapCluster[];
  center?: { lat: number; lng: number; zoom: number } | null;
  height?: string;
  showHeat?: boolean;
}

const RISK_COLOR: Record<string, string> = {
  Low: "#22c55e",
  Moderate: "#facc15",
  High: "#fb923c",
  Critical: "#ef4444",
};

export function AccidentMap({
  points = [],
  clusters = [],
  center,
  height = "500px",
  showHeat = true,
}: AccidentMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mapRef = useRef<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const layersRef = useRef<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const heatRef = useRef<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const LRef = useRef<any>(null);
  const readyRef = useRef(false);
  const mountedRef = useRef(true);

  // Init map once (client only)
  useEffect(() => {
    let cancelled = false;
    mountedRef.current = true;
    (async () => {
      if (typeof window === "undefined") return;
      if (!containerRef.current || mapRef.current) return;
      const Lmod = await import("leaflet");
      // @ts-expect-error no types for leaflet.heat
      await import("leaflet.heat");
      const L = Lmod.default ?? Lmod;
      if (cancelled || !containerRef.current) return;
      LRef.current = L;

      delete (L.Icon.Default.prototype as unknown as { _getIconUrl?: unknown })._getIconUrl;
      L.Icon.Default.mergeOptions({
        iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
        iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
        shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
      });

      const map = L.map(containerRef.current, { zoomControl: true, worldCopyJump: true }).setView(
        [20.5937, 78.9629],
        4,
      );
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: "&copy; OpenStreetMap",
      }).addTo(map);
      mapRef.current = map;
      layersRef.current = L.layerGroup().addTo(map);
      readyRef.current = true;
      setTimeout(() => {
        if (mountedRef.current && mapRef.current) {
          mapRef.current.invalidateSize(false);
          updateLayers();
        }
      }, 0);
      // trigger a layer update
      updateLayers();
    })();
    return () => {
      cancelled = true;
      mountedRef.current = false;
      readyRef.current = false;
      if (mapRef.current) {
        try {
          mapRef.current.off();
          mapRef.current.stop?.();
          mapRef.current.remove();
        } catch {
          // ignore cleanup race from Leaflet transitions
        }
        mapRef.current = null;
      }
      layersRef.current = null;
      heatRef.current = null;
      LRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update center/zoom
  useEffect(() => {
    if (mapRef.current && center) {
      mapRef.current.stop?.();
      mapRef.current.setView([center.lat, center.lng], center.zoom, { animate: false });
    }
  }, [center]);

  function updateLayers() {
    const L = LRef.current;
    const map = mapRef.current;
    const layers = layersRef.current;
    if (!L || !map || !layers || !mountedRef.current || !containerRef.current) return;
    layers.clearLayers();
    if (heatRef.current && map.hasLayer?.(heatRef.current)) {
      map.removeLayer(heatRef.current);
      heatRef.current = null;
    }

    if (showHeat && points.length > 0) {
      const heatData: [number, number, number][] = points.map((p) => [
        p.lat,
        p.lng,
        Math.min(1, (p.severity ?? 1) / 4),
      ]);
      heatRef.current = L.heatLayer(heatData, {
        radius: 22,
        blur: 18,
        maxZoom: 12,
        max: 1.0,
        gradient: {
          0.2: "#3b82f6",
          0.4: "#22c55e",
          0.6: "#facc15",
          0.8: "#fb923c",
          1.0: "#ef4444",
        },
      }).addTo(map);
    }

    const sample = points.slice(0, 200);
    for (const p of sample) {
      L.circleMarker([p.lat, p.lng], {
        radius: 3 + (p.severity ?? 1),
        color: "#60a5fa",
        fillColor: "#60a5fa",
        fillOpacity: 0.7,
        weight: 1,
      })
        .bindPopup(`<b>${p.label ?? "Accident"}</b><br/>Severity: ${p.severity ?? "—"}`)
        .addTo(layers);
    }

    for (const c of clusters) {
      const color = RISK_COLOR[c.risk] ?? "#ef4444";
      const radius = 10 + Math.min(30, Math.log(c.count + 1) * 6);
      L.circleMarker([c.lat, c.lng], {
        radius,
        color,
        fillColor: color,
        fillOpacity: 0.55,
        weight: 2,
      })
        .bindPopup(
          `<b>⚠️ Black Spot</b><br/>${c.label}<br/>Incidents: <b>${c.count}</b><br/>Risk: <b style="color:${color}">${c.risk}</b>`,
        )
        .addTo(layers);
    }
  }

  // Update layers when data changes
  useEffect(() => {
    if (readyRef.current) {
      mapRef.current?.invalidateSize?.(false);
      updateLayers();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [points, clusters, showHeat]);

  return (
    <div
      className="rounded-xl overflow-hidden border border-border shadow-elegant relative"
      style={{ height }}
    >
      <div ref={containerRef} style={{ height: "100%", width: "100%" }} />
    </div>
  );
}
