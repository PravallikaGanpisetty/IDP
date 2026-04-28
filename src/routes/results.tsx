import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { AppLayout } from "@/components/AppLayout";
import { AccidentMap, type MapCluster } from "@/components/AccidentMap";
import { detectBlackspots } from "@/server/accidents";
import { Crosshair, Loader2, Search, AlertTriangle, MapPin, ShieldAlert } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/results")({
  component: ResultsPage,
  head: () => ({
    meta: [
      { title: "Black Spot Detection — AI Accident Prevention System" },
      {
        name: "description",
        content:
          "Run KMeans clustering and ensemble risk modeling to identify accident black spots in any region.",
      },
    ],
  }),
});

const RISK_BG: Record<string, string> = {
  Low: "bg-success/15 border-success/40 text-success",
  Moderate: "bg-warning/15 border-warning/40 text-warning",
  High: "bg-orange-500/15 border-orange-500/40 text-orange-400",
  Critical: "bg-destructive/15 border-destructive/40 text-destructive",
};

type DetectResult = Awaited<ReturnType<typeof detectBlackspots>>;
type Cluster = DetectResult["clusters"][number];

function ResultsPage() {
  const [region, setRegion] = useState("");
  const [k, setK] = useState(15);
  const [loading, setLoading] = useState(false);
  const [clusters, setClusters] = useState<Cluster[]>([]);
  const [total, setTotal] = useState(0);
  const [center, setCenter] = useState<{ lat: number; lng: number; zoom: number } | null>(null);
  const prefersReducedMotion = useReducedMotion();

  const run = async () => {
    setLoading(true);
    try {
      const r = await detectBlackspots({ data: { k, region } });
      setClusters(r.clusters);
      setTotal(r.total);
      if (r.clusters.length > 0) {
        const avgLat = r.clusters.reduce((a, c) => a + c.lat, 0) / r.clusters.length;
        const avgLng = r.clusters.reduce((a, c) => a + c.lng, 0) / r.clusters.length;
        setCenter({ lat: avgLat, lng: avgLng, zoom: region ? 8 : 3 });
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    run(); /* eslint-disable-next-line react-hooks/exhaustive-deps */
  }, []);

  const mapClusters: MapCluster[] = clusters.map((c) => ({
    lat: c.lat,
    lng: c.lng,
    count: c.count,
    label: c.locality,
    risk: c.risk.level,
  }));

  return (
    <AppLayout>
      <div className="max-w-7xl mx-auto p-6 space-y-6">
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.2 }}
        >
          <h1 className="text-3xl md:text-4xl font-bold flex items-center gap-3">
            <Crosshair className="h-8 w-8 text-primary" /> Black Spot{" "}
            <span className="text-gradient">Detection</span>
          </h1>
          <p className="text-muted-foreground mt-1">
            Find the most risky places from accident records in a simple way.
          </p>
        </motion.div>

        <div className="glass rounded-xl p-5 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              maxLength={100}
              placeholder="Search city, state, country, town, or village"
              className="pl-9"
            />
          </div>
          <div className="flex gap-2">
            <Input
              type="number"
              value={k}
              min={2}
              max={50}
              onChange={(e) => setK(parseInt(e.target.value, 10) || 15)}
              placeholder="K (clusters)"
            />
            <Button
              onClick={run}
              disabled={loading}
              className="bg-gradient-primary whitespace-nowrap"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Detect"}
            </Button>
          </div>
        </div>

        {/* Summary */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            {
              label: "Records analyzed",
              value: total.toLocaleString(),
              icon: <MapPin className="h-5 w-5" />,
            },
            {
              label: "Black spots found",
              value: clusters.length,
              icon: <Crosshair className="h-5 w-5" />,
            },
            {
              label: "Critical zones",
              value: clusters.filter((c) => c.risk.level === "Critical").length,
              icon: <ShieldAlert className="h-5 w-5" />,
            },
            {
              label: "Highest incident count",
              value: clusters[0]?.count ?? 0,
              icon: <AlertTriangle className="h-5 w-5" />,
            },
          ].map((s, i) => (
            <motion.div
              key={i}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                delay: prefersReducedMotion ? 0 : i * 0.03,
                duration: prefersReducedMotion ? 0 : 0.2,
              }}
              className="glass rounded-xl p-4"
            >
              <div className="flex items-start justify-between">
                <div>
                  <div className="text-xs uppercase text-muted-foreground">{s.label}</div>
                  <div className="text-2xl font-bold mt-1 text-gradient">{s.value}</div>
                </div>
                <div className="text-primary">{s.icon}</div>
              </div>
            </motion.div>
          ))}
        </div>

        <AccidentMap clusters={mapClusters} center={center} height="500px" showHeat={false} />

        {/* Cluster list */}
        <div className="space-y-3">
          <h2 className="text-xl font-semibold">Detected Black Spots</h2>
          {clusters.length === 0 && !loading && (
            <div className="glass rounded-xl p-6 text-sm text-muted-foreground text-center">
              No clusters found for this region. Try a different search or upload more data.
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {clusters.map((c, i) => (
              <motion.div
                key={c.id}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  delay: prefersReducedMotion ? 0 : i * 0.02,
                  duration: prefersReducedMotion ? 0 : 0.2,
                }}
                className="glass rounded-xl p-5 hover-lift"
              >
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <div className="text-xs text-muted-foreground">Cluster #{c.id + 1}</div>
                    <div className="font-semibold mt-0.5">{c.locality}</div>
                  </div>
                  <span className={`text-xs px-2 py-1 rounded-md border ${RISK_BG[c.risk.level]}`}>
                    {c.risk.level}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <div className="text-muted-foreground text-xs">Incidents</div>
                    <div className="font-bold text-lg">{c.count}</div>
                  </div>
                  <div>
                    <div className="text-muted-foreground text-xs">Risk Score</div>
                    <div className="font-bold text-lg">{c.risk.score}/100</div>
                  </div>
                  <div className="col-span-2">
                    <div className="text-muted-foreground text-xs mb-1">Avg. severity</div>
                    <div className="h-2 bg-secondary rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-primary"
                        style={{ width: `${(c.severityAvg / 4) * 100}%` }}
                      />
                    </div>
                  </div>
                </div>
                <div className="mt-3 pt-3 border-t border-border">
                  <div className="text-xs text-muted-foreground mb-1.5">Risk factors:</div>
                  <ul className="text-xs space-y-1">
                    {c.risk.factors.slice(0, 3).map((f, j) => (
                      <li key={j} className="flex items-start gap-1.5">
                        <span className="text-primary mt-0.5">•</span> {f}
                      </li>
                    ))}
                  </ul>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
