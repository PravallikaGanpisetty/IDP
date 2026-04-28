import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { AppLayout } from "@/components/AppLayout";
import { AccidentMap, type MapPoint } from "@/components/AccidentMap";
import { getRouteAlerts, searchAccidents, seedDataset } from "@/server/accidents";
import { Search, Loader2, MapPin, BellRing, TriangleAlert, CloudRain } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/map")({
  component: MapPage,
  head: () => ({
    meta: [
      { title: "Live Heatmap — AI Accident Prevention System" },
      {
        name: "description",
        content: "Interactive global accident heatmap. Search any city, state, or country.",
      },
    ],
  }),
});

function MapPage() {
  const [points, setPoints] = useState<MapPoint[]>([]);
  const [center, setCenter] = useState<{ lat: number; lng: number; zoom: number } | null>(null);
  const [query, setQuery] = useState(() => localStorage.getItem("mapQuery") || "");
  const [routeName, setRouteName] = useState(() => localStorage.getItem("mapRouteName") || "");
  const [loading, setLoading] = useState(true);
  const [count, setCount] = useState(0);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeInfo, setRouteInfo] = useState<Awaited<ReturnType<typeof getRouteAlerts>> | null>(
    null,
  );
  const [seeding, setSeeding] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const prefersReducedMotion = useReducedMotion();

  const fetchData = async (q: string) => {
    setLoading(true);
    try {
      const r = await searchAccidents({ data: { query: q } });
      setPoints(
        r.rows.map((x) => ({
          lat: x.lat,
          lng: x.lng,
          severity: x.severity,
          label: `${x.city}, ${x.country}`,
        })),
      );
      setCenter(r.center);
      setCount(r.rows.length);
    } finally {
      setLoading(false);
    }
  };

  const loadRouteInfo = async (location: string, route: string) => {
    if (!location.trim()) {
      setRouteInfo(null);
      return;
    }
    setRouteLoading(true);
    try {
      const result = await getRouteAlerts({ data: { location, route } });
      setRouteInfo(result);
    } finally {
      setRouteLoading(false);
    }
  };

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        let r = await searchAccidents({ data: { query: "" } });
        if (r.rows.length === 0) {
          await seedDataset();
          r = await searchAccidents({ data: { query: "" } });
        }
        setPoints(
          r.rows.map((x) => ({
            lat: x.lat,
            lng: x.lng,
            severity: x.severity,
            label: `${x.city}, ${x.country}`,
          })),
        );
        setCenter(r.center);
        setCount(r.rows.length);
      } catch (error) {
        console.error(error);
      } finally {
        setLoading(false);
      }
      loadRouteInfo("India", "");
    })();
  }, []);

  return (
    <AppLayout>
      <div className="max-w-7xl mx-auto p-6 space-y-5">
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <h1 className="text-3xl md:text-4xl font-bold flex items-center gap-3">
            <MapPin className="h-8 w-8 text-primary" /> Live{" "}
            <span className="text-gradient">Heatmap</span>
          </h1>
          <p className="text-muted-foreground mt-1">
            Search any place and quickly see risky zones, weather patterns, and route alerts.
          </p>
        </motion.div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            fetchData(query);
            loadRouteInfo(query || "India", routeName);
            localStorage.setItem("mapQuery", query);
            localStorage.setItem("mapRouteName", routeName);
          }}
          className="glass rounded-xl p-4 flex flex-col gap-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold">Search Controls</h3>
            <Button
              onClick={async () => {
                setSeeding(true);
                try {
                  await seedDataset();
                  fetchData("");
                  loadRouteInfo("India", "");
                } finally {
                  setSeeding(false);
                }
              }}
              disabled={seeding}
              variant="outline"
              className="flex items-center gap-2"
            >
              {seeding ? <Loader2 className="h-4 w-4 animate-spin" /> : <Database className="h-4 w-4" />}
              Seed Data
            </Button>
          </div>
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                maxLength={100}
                placeholder="Search city, state, country, town, or village"
                className="pl-9"
              />
            </div>
            <div className="relative flex-1">
              <TriangleAlert className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                value={routeName}
                onChange={(e) => setRouteName(e.target.value)}
                maxLength={140}
                placeholder="Optional route or road name"
                className="pl-9"
              />
            </div>
            <Button
              type="submit"
              disabled={loading || routeLoading}
              className="bg-gradient-primary"
            >
              {loading || routeLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Search"}
            </Button>
            {(query || routeName) && (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setQuery("");
                  setRouteName("");
                  localStorage.removeItem("mapQuery");
                  localStorage.removeItem("mapRouteName");
                  fetchData("");
                  loadRouteInfo("India", "");
                }}
              >
                Reset
              </Button>
            )}
          </div>
          {searchError && (
            <div className="text-sm text-destructive bg-destructive/10 p-2 rounded">
              Error: {searchError}
            </div>
          )}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
            <div className="glass rounded-lg p-4 lg:col-span-2">
              <div className="flex items-center gap-2 text-sm font-medium text-foreground">
                <BellRing className="h-4 w-4 text-primary" /> Travel alert for{" "}
                {routeInfo?.routeLabel ?? (query || "this area")}
              </div>
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
                <div className="rounded-lg border border-border bg-background/30 p-3">
                  <div className="text-xs text-muted-foreground">Weather</div>
                  <div className="mt-1 font-semibold flex items-center gap-2">
                    <CloudRain className="h-4 w-4 text-primary" />{" "}
                    {routeInfo?.weather ?? "Loading..."}
                  </div>
                </div>
                <div className="rounded-lg border border-border bg-background/30 p-3">
                  <div className="text-xs text-muted-foreground">Risk level</div>
                  <div className="mt-1 font-semibold">
                    {routeInfo
                      ? `${routeInfo.riskLevel} (${routeInfo.riskScore}/100)`
                      : "Loading..."}
                  </div>
                </div>
                <div className="rounded-lg border border-border bg-background/30 p-3">
                  <div className="text-xs text-muted-foreground">Black spots nearby</div>
                  <div className="mt-1 font-semibold">{routeInfo?.blackspotCount ?? 0}</div>
                </div>
              </div>
            </div>
            <div className="glass rounded-lg p-4">
              <div className="text-sm font-medium text-foreground">Nearby warning points</div>
              <div className="mt-3 space-y-2 text-sm text-muted-foreground">
                {(routeInfo?.nearbyBlackspots ?? []).slice(0, 3).map((spot) => (
                  <div
                    key={spot.name}
                    className="flex items-center justify-between rounded-md border border-border bg-background/30 px-3 py-2"
                  >
                    <span className="truncate pr-3">{spot.name}</span>
                    <span className="text-foreground font-medium">{spot.count}</span>
                  </div>
                ))}
                {!routeInfo?.nearbyBlackspots?.length && <div>No major black spot found yet.</div>}
              </div>
            </div>
          </div>
        </form>

        <div className="text-sm text-muted-foreground">
          {loading ? (
            "Loading…"
          ) : (
            <>
              Showing{" "}
              <span className="text-foreground font-semibold">{count.toLocaleString()}</span>{" "}
              incidents
              {query && (
                <>
                  {" "}
                  for "<span className="text-primary">{query}</span>"
                </>
              )}
            </>
          )}
        </div>

        {routeInfo && (
          <div className="glass rounded-xl p-4 space-y-2">
            <div className="text-sm font-medium text-foreground">Safety notes</div>
            <ul className="space-y-2 text-sm text-muted-foreground">
              {routeInfo.alerts.map((alert) => (
                <li key={alert} className="flex items-start gap-2">
                  <span className="mt-1 h-2 w-2 rounded-full bg-primary" />
                  <span>{alert}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <AccidentMap points={points} center={center} height="640px" showHeat />

        <div className="glass rounded-xl p-4 text-xs text-muted-foreground flex flex-wrap gap-4">
          <div className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-full" style={{ background: "#3b82f6" }} /> Low
            intensity
          </div>
          <div className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-full" style={{ background: "#22c55e" }} /> Low-moderate
          </div>
          <div className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-full" style={{ background: "#facc15" }} /> Moderate
          </div>
          <div className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-full" style={{ background: "#fb923c" }} /> High
          </div>
          <div className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-full" style={{ background: "#ef4444" }} /> Critical
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
