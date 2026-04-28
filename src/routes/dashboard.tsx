import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { AppLayout } from "@/components/AppLayout";
import { StatCard } from "@/components/StatCard";
import { AccidentMap, type MapPoint } from "@/components/AccidentMap";
import { getStats, searchAccidents, seedDataset } from "@/server/accidents";
import { BarChart3, AlertTriangle, MapPin, Activity, Search, Loader2, Database, CheckCircle } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
} from "recharts";

export const Route = createFileRoute("/dashboard")({
  component: Dashboard,
  head: () => ({
    meta: [
      { title: "Dashboard — AI Accident Prevention System" },
      {
        name: "description",
        content: "Live accident analytics: charts, statistics, and global heatmap of incidents.",
      },
    ],
  }),
});

const COLORS = [
  "hsl(var(--chart-1))",
  "hsl(var(--chart-2))",
  "hsl(var(--chart-3))",
  "hsl(var(--chart-4))",
  "hsl(var(--chart-5))",
];
type Stats = Awaited<ReturnType<typeof getStats>>;

function Dashboard() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [points, setPoints] = useState<MapPoint[]>([]);
  const [center, setCenter] = useState<{ lat: number; lng: number; zoom: number } | null>(null);
  const [query, setQuery] = useState(() => localStorage.getItem("dashboardQuery") || "");
  const [searching, setSearching] = useState(false);
  const [resultCount, setResultCount] = useState<number | null>(null);
  const [seeding, setSeeding] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const prefersReducedMotion = useReducedMotion();

  const loadAll = async () => {
    let s = await getStats();
    if (s.total === 0) {
      await seedDataset();
      s = await getStats();
    }
    setStats(s);
    const r = await searchAccidents({ data: { query: "" } });
    setPoints(
      r.rows.map((x) => ({
        lat: x.lat,
        lng: x.lng,
        severity: x.severity,
        label: `${x.city}, ${x.country}`,
      })),
    );
    setResultCount(r.rows.length);
  };

  useEffect(() => {
    loadAll().catch(console.error);
  }, []);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setSearching(true);
    setSearchError(null);
    localStorage.setItem("dashboardQuery", query);
    try {
      const r = await searchAccidents({ data: { query } });
      setPoints(
        r.rows.map((x) => ({
          lat: x.lat,
          lng: x.lng,
          severity: x.severity,
          label: `${x.city}, ${x.country}`,
        })),
      );
      setCenter(r.center);
      setResultCount(r.rows.length);
    } catch (error) {
      setSearchError(error instanceof Error ? error.message : "Search failed");
      setResultCount(0);
    } finally {
      setSearching(false);
    }
  };

  const colors = ["#60a5fa", "#f472b6", "#fbbf24", "#34d399", "#f87171"];

  return (
    <AppLayout>
      <div className="max-w-7xl mx-auto p-6 space-y-6">
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.2 }}
        >
          <h1 className="text-3xl md:text-4xl font-bold">
            Analytics <span className="text-gradient">Dashboard</span>
          </h1>
          <p className="text-muted-foreground mt-1">
            Simple charts, accident counts, and hotspot view for the selected place.
          </p>
        </motion.div>

        {/* Stats grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <StatCard
            label="Total Incidents"
            value={(stats?.total ?? 0).toLocaleString()}
            sub="all regions"
            icon={<Activity className="h-5 w-5" />}
            delay={0}
          />
          <StatCard
            label="Total Casualties"
            value={(stats?.totalCasualties ?? 0).toLocaleString()}
            sub="across dataset"
            icon={<AlertTriangle className="h-5 w-5" />}
            delay={0.05}
          />
          <StatCard
            label="Top Country"
            value={stats?.byCountry[0]?.name ?? "—"}
            sub={`${stats?.byCountry[0]?.count ?? 0} incidents`}
            icon={<MapPin className="h-5 w-5" />}
            delay={0.1}
          />
          <StatCard
            label="Cities Tracked"
            value={stats?.byCountry.length ?? 0}
            sub="distinct countries"
            icon={<BarChart3 className="h-5 w-5" />}
            delay={0.15}
          />
        </div>

        {/* Search + map */}
        <div className="glass rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold">Search & Map</h3>
            <Button
              onClick={async () => {
                setSeeding(true);
                try {
                  await seedDataset();
                  await loadAll();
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
          <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-3">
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
            <Button type="submit" disabled={searching} className="bg-gradient-primary">
              {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : "Search"}
            </Button>
            {query && (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setQuery("");
                  localStorage.removeItem("dashboardQuery");
                  loadAll();
                }}
              >
                Clear
              </Button>
            )}
          </form>
          {searchError && (
            <div className="text-sm text-destructive bg-destructive/10 p-2 rounded">
              Error: {searchError}
            </div>
          )}
          {resultCount !== null && (
            <div className="text-sm text-muted-foreground flex items-center gap-2">
              <CheckCircle className="h-4 w-4 text-green-500" />
              Showing {resultCount.toLocaleString()} incidents
              {query && ` matching "${query}"`}
            </div>
          )}
          <AccidentMap points={points} center={center} height="500px" />
        </div>

        {/* Charts grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="glass rounded-xl p-5">
            <h3 className="font-semibold mb-4">Accidents by Country (Top 10)</h3>
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={stats?.byCountry ?? []}>
                <CartesianGrid stroke="rgba(255,255,255,0.05)" />
                <XAxis
                  dataKey="name"
                  tick={{ fill: "rgba(255,255,255,0.6)", fontSize: 11 }}
                  angle={-25}
                  textAnchor="end"
                  height={60}
                />
                <YAxis tick={{ fill: "rgba(255,255,255,0.6)", fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    background: "rgba(20,20,40,0.95)",
                    border: "1px solid rgba(255,255,255,0.1)",
                    borderRadius: 8,
                  }}
                />
                <Bar dataKey="count" fill="#60a5fa" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="glass rounded-xl p-5">
            <h3 className="font-semibold mb-4">Trend Over Last 12 Months</h3>
            <ResponsiveContainer width="100%" height={280}>
              <LineChart data={stats?.monthSeries ?? []}>
                <CartesianGrid stroke="rgba(255,255,255,0.05)" />
                <XAxis dataKey="month" tick={{ fill: "rgba(255,255,255,0.6)", fontSize: 11 }} />
                <YAxis tick={{ fill: "rgba(255,255,255,0.6)", fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    background: "rgba(20,20,40,0.95)",
                    border: "1px solid rgba(255,255,255,0.1)",
                    borderRadius: 8,
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="count"
                  stroke="#f472b6"
                  strokeWidth={2.5}
                  dot={{ fill: "#f472b6", r: 3 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div className="glass rounded-xl p-5">
            <h3 className="font-semibold mb-4">Severity Distribution</h3>
            <ResponsiveContainer width="100%" height={280}>
              <PieChart>
                <Pie
                  data={stats?.bySeverity ?? []}
                  dataKey="count"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={90}
                  label
                >
                  {(stats?.bySeverity ?? []).map((_, i) => (
                    <Cell key={i} fill={colors[i % colors.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    background: "rgba(20,20,40,0.95)",
                    border: "1px solid rgba(255,255,255,0.1)",
                    borderRadius: 8,
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <div className="glass rounded-xl p-5">
            <h3 className="font-semibold mb-4">By Weather Condition</h3>
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={stats?.byWeather ?? []}>
                <CartesianGrid stroke="rgba(255,255,255,0.05)" />
                <XAxis dataKey="name" tick={{ fill: "rgba(255,255,255,0.6)", fontSize: 11 }} />
                <YAxis tick={{ fill: "rgba(255,255,255,0.6)", fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    background: "rgba(20,20,40,0.95)",
                    border: "1px solid rgba(255,255,255,0.1)",
                    borderRadius: 8,
                  }}
                />
                <Bar dataKey="count" fill="#fbbf24" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
