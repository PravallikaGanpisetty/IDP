import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { supabase } from "@/integrations/supabase/client";
import { kmeans, predictRisk, type GeoPoint } from "@/lib/ml";
import { CITIES } from "@/lib/cities";

function normalizeText(value: string) {
  return value.trim().toLowerCase();
}

function summarizeWeather(weather?: string | null) {
  const text = (weather ?? "Unknown").toLowerCase();
  if (text.includes("rain"))
    return { label: weather ?? "Rain", note: "Wet road. Slow down and keep more distance." };
  if (text.includes("fog"))
    return { label: weather ?? "Fog", note: "Low visibility. Use lights and drive carefully." };
  if (text.includes("storm"))
    return { label: weather ?? "Storm", note: "High weather risk. Avoid fast travel if possible." };
  if (text.includes("snow"))
    return { label: weather ?? "Snow", note: "Road grip may be low. Brake gently." };
  if (text.includes("cloud"))
    return {
      label: weather ?? "Cloudy",
      note: "Visibility is fair, but road conditions can change.",
    };
  if (text.includes("clear"))
    return {
      label: weather ?? "Clear",
      note: "Weather is stable, but black spots may still be risky.",
    };
  return { label: weather ?? "Unknown", note: "Check local conditions before travel." };
}

function buildTravelAdvice(score: number, weather?: string | null) {
  const weatherInfo = summarizeWeather(weather);
  if (score >= 75) return `Very high route risk. ${weatherInfo.note}`;
  if (score >= 55) return `High route risk. ${weatherInfo.note}`;
  if (score >= 35) return `Moderate route risk. ${weatherInfo.note}`;
  return `Lower route risk right now. ${weatherInfo.note}`;
}

// ---- Seed dataset (idempotent: re-runs only if seed dataset missing) ----
export const seedDataset = createServerFn({ method: "POST" }).handler(async () => {
  const { data: existing } = await supabase
    .from("datasets")
    .select("id, record_count")
    .eq("source", "seed")
    .maybeSingle();
  if (existing && existing.record_count > 0) {
    return { ok: true, seeded: false, recordCount: existing.record_count };
  }

  // Create dataset row
  const { data: ds, error: dsErr } = await supabase
    .from("datasets")
    .insert({
      name: "Global Accident Seed Dataset",
      source: "seed",
      record_count: 0,
      user_id: null,
    })
    .select("id")
    .single();
  if (dsErr || !ds) throw new Error(dsErr?.message ?? "Failed to create seed dataset");

  // Generate ~5000 records weighted toward India.
  const TARGET = 5000;
  const indiaCities = CITIES.filter((c) => c.country === "India");
  const otherCities = CITIES.filter((c) => c.country !== "India");
  const weathers = ["Clear", "Cloudy", "Rain", "Fog", "Snow", "Storm"];
  const roads = [
    "Highway",
    "Expressway",
    "Urban Street",
    "Rural Road",
    "National Highway",
    "City Junction",
  ];
  const times = ["Morning Rush", "Afternoon", "Evening Rush", "Night", "Midnight", "Dawn"];

  let s = 12345;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const pick = <T>(arr: T[]) => arr[Math.floor(rand() * arr.length)];

  const rows: Array<{
    dataset_id: string;
    lat: number;
    lng: number;
    city: string;
    state: string | null;
    country: string;
    severity: number;
    weather: string;
    road_type: string;
    time_of_day: string;
    vehicles_involved: number;
    casualties: number;
    occurred_at: string;
  }> = [];

  for (let i = 0; i < TARGET; i++) {
    // 70% India, 30% global
    const c = rand() < 0.7 ? pick(indiaCities) : pick(otherCities);
    // Jitter within ~25km
    const jitterLat = (rand() - 0.5) * 0.4;
    const jitterLng = (rand() - 0.5) * 0.4;
    const sev = 1 + Math.floor(rand() * 4); // 1..4
    const veh = 1 + Math.floor(rand() * 4);
    const cas = Math.floor(rand() * (sev * 2));
    const daysAgo = Math.floor(rand() * 730);
    const date = new Date(Date.now() - daysAgo * 86400000).toISOString();
    rows.push({
      dataset_id: ds.id,
      lat: c.lat + jitterLat,
      lng: c.lng + jitterLng,
      city: c.city,
      state: c.state,
      country: c.country,
      severity: sev,
      weather: pick(weathers),
      road_type: pick(roads),
      time_of_day: pick(times),
      vehicles_involved: veh,
      casualties: cas,
      occurred_at: date,
    });
  }

  // Batch insert (chunks of 500)
  for (let i = 0; i < rows.length; i += 500) {
    const chunk = rows.slice(i, i + 500);
    const { error } = await supabase.from("accidents").insert(chunk);
    if (error) throw new Error(`Insert chunk failed: ${error.message}`);
  }
  await supabase.from("datasets").update({ record_count: rows.length }).eq("id", ds.id);

  return { ok: true, seeded: true, recordCount: rows.length };
});

// ---- Stats for dashboard ----
export const getStats = createServerFn({ method: "GET" }).handler(async () => {
  const { count: total } = await supabase
    .from("accidents")
    .select("*", { count: "exact", head: true });

  const { data: rows } = await supabase
    .from("accidents")
    .select("country, severity, weather, road_type, time_of_day, casualties, occurred_at")
    .limit(5000);

  const byCountry: Record<string, number> = {};
  const bySeverity: Record<string, number> = {};
  const byWeather: Record<string, number> = {};
  const byTime: Record<string, number> = {};
  const byMonth: Record<string, number> = {};
  let totalCasualties = 0;

  for (const r of rows ?? []) {
    byCountry[r.country] = (byCountry[r.country] ?? 0) + 1;
    bySeverity[`Sev ${r.severity}`] = (bySeverity[`Sev ${r.severity}`] ?? 0) + 1;
    if (r.weather) byWeather[r.weather] = (byWeather[r.weather] ?? 0) + 1;
    if (r.time_of_day) byTime[r.time_of_day] = (byTime[r.time_of_day] ?? 0) + 1;
    totalCasualties += r.casualties ?? 0;
    if (r.occurred_at) {
      const m = r.occurred_at.slice(0, 7);
      byMonth[m] = (byMonth[m] ?? 0) + 1;
    }
  }

  const monthSeries = Object.entries(byMonth)
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-12)
    .map(([month, count]) => ({ month, count }));

  return {
    total: total ?? 0,
    totalCasualties,
    byCountry: Object.entries(byCountry)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10),
    bySeverity: Object.entries(bySeverity).map(([name, count]) => ({ name, count })),
    byWeather: Object.entries(byWeather).map(([name, count]) => ({ name, count })),
    byTime: Object.entries(byTime).map(([name, count]) => ({ name, count })),
    monthSeries,
  };
});

// ---- Search accidents (returns capped result set + region center) ----
const searchSchema = z.object({ query: z.string().trim().max(100).default("") });
export const searchAccidents = createServerFn({ method: "POST" })
  .inputValidator((d: { query: string }) => searchSchema.parse(d))
  .handler(async ({ data }) => {
    const q = data.query.trim();
    let builder = supabase
      .from("accidents")
      .select(
        "id, lat, lng, city, state, country, severity, weather, road_type, time_of_day, vehicles_involved, casualties, occurred_at",
      );

    if (q.length > 0) {
      // Match on city, state, or country (case-insensitive)
      builder = builder.or(`city.ilike.%${q}%,state.ilike.%${q}%,country.ilike.%${q}%`);
    }
    const { data: rows, error } = await builder.limit(2000);
    if (error) return { rows: [], center: null, error: error.message };

    let center: { lat: number; lng: number; zoom: number } | null = null;
    if (rows && rows.length > 0) {
      const avgLat = rows.reduce((a, r) => a + r.lat, 0) / rows.length;
      const avgLng = rows.reduce((a, r) => a + r.lng, 0) / rows.length;
      center = { lat: avgLat, lng: avgLng, zoom: q ? 8 : 3 };
    } else if (q.length > 0) {
      // Fallback to known city ref
      const ref = CITIES.find((c) =>
        [c.city, c.state, c.country].some((v) => v?.toLowerCase().includes(q.toLowerCase())),
      );
      if (ref) center = { lat: ref.lat, lng: ref.lng, zoom: 8 };
    }
    return { rows: rows ?? [], center, error: null };
  });

// ---- Detect black spots via KMeans + risk scoring ----
const detectSchema = z.object({
  k: z.number().int().min(2).max(50).default(15),
  region: z.string().trim().max(100).default(""),
});
export const detectBlackspots = createServerFn({ method: "POST" })
  .inputValidator((d: { k: number; region: string }) => detectSchema.parse(d))
  .handler(async ({ data }) => {
    let builder = supabase
      .from("accidents")
      .select(
        "lat, lng, severity, weather, road_type, time_of_day, vehicles_involved, city, state, country",
      );
    if (data.region.length > 0) {
      builder = builder.or(
        `city.ilike.%${data.region}%,state.ilike.%${data.region}%,country.ilike.%${data.region}%`,
      );
    }
    const { data: rows, error } = await builder.limit(5000);
    if (error || !rows || rows.length === 0) {
      return { clusters: [], total: 0, error: error?.message ?? "No data" };
    }

    const points: (GeoPoint & { idx: number })[] = rows.map((r, i) => ({
      lat: r.lat,
      lng: r.lng,
      weight: r.severity,
      idx: i,
    }));
    const k = Math.min(data.k, Math.max(2, Math.floor(rows.length / 20)));
    const clusters = kmeans(points, k);

    // Enrich each cluster with risk
    const enriched = clusters.map((c) => {
      const sample = rows[c.points[0]];
      const risk = predictRisk({
        weather: sample.weather,
        roadType: sample.road_type,
        timeOfDay: sample.time_of_day,
        vehiclesInvolved: sample.vehicles_involved,
        hotspotCount: c.count,
      });
      // Determine dominant locality
      const localities: Record<string, number> = {};
      for (const i of c.points) {
        const r = rows[i];
        const key = `${r.city}, ${r.state ?? ""} ${r.country}`.trim();
        localities[key] = (localities[key] ?? 0) + 1;
      }
      const dominant = Object.entries(localities).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "Unknown";
      return {
        id: c.id,
        lat: c.lat,
        lng: c.lng,
        count: c.count,
        severityAvg: Math.round(c.severityAvg * 100) / 100,
        risk,
        locality: dominant,
      };
    });

    return { clusters: enriched, total: rows.length, error: null };
  });

const routeAlertSchema = z.object({
  location: z.string().trim().min(1).max(100),
  route: z.string().trim().max(140).optional().default(""),
});

export const getRouteAlerts = createServerFn({ method: "POST" })
  .inputValidator((d: z.infer<typeof routeAlertSchema>) => routeAlertSchema.parse(d))
  .handler(async ({ data }) => {
    const location = normalizeText(data.location);
    const route = normalizeText(data.route ?? "");

    let builder = supabase
      .from("accidents")
      .select(
        "lat, lng, city, state, country, severity, weather, road_type, time_of_day, vehicles_involved, casualties, occurred_at",
      );

    builder = builder.or(
      `city.ilike.%${location}%,state.ilike.%${location}%,country.ilike.%${location}%`,
    );

    const { data: rows, error } = await builder.limit(1500);
    if (error) {
      return {
        locationLabel: data.location,
        routeLabel: data.route || data.location,
        weather: "Unknown",
        riskLevel: "Moderate" as const,
        riskScore: 40,
        blackspotCount: 0,
        alerts: ["Could not load route safety details right now."],
        nearbyBlackspots: [],
      };
    }

    const filteredRows = (rows ?? []).filter((row) => {
      if (!route) return true;
      const haystack =
        `${row.city} ${row.state ?? ""} ${row.country} ${row.road_type ?? ""}`.toLowerCase();
      return haystack.includes(route) || haystack.includes(location);
    });

    const activeRows = filteredRows.length > 0 ? filteredRows : (rows ?? []);
    if (activeRows.length === 0) {
      return {
        locationLabel: data.location,
        routeLabel: data.route || data.location,
        weather: "Unknown",
        riskLevel: "Moderate" as const,
        riskScore: 35,
        blackspotCount: 0,
        alerts: ["No accident records found for this place yet."],
        nearbyBlackspots: [],
      };
    }

    const weatherCounts: Record<string, number> = {};
    const roadCounts: Record<string, number> = {};
    const localityCounts: Record<string, number> = {};
    let totalVehicles = 0;
    let totalSeverity = 0;

    for (const row of activeRows) {
      const weatherKey = row.weather ?? "Unknown";
      const roadKey = row.road_type ?? "Road";
      const localityKey = `${row.city}, ${row.state ?? row.country}`;
      weatherCounts[weatherKey] = (weatherCounts[weatherKey] ?? 0) + 1;
      roadCounts[roadKey] = (roadCounts[roadKey] ?? 0) + 1;
      localityCounts[localityKey] = (localityCounts[localityKey] ?? 0) + 1;
      totalVehicles += row.vehicles_involved ?? 1;
      totalSeverity += row.severity ?? 1;
    }

    const topWeather =
      Object.entries(weatherCounts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "Unknown";
    const topRoad = Object.entries(roadCounts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "Road";
    const avgVehicles = Math.max(1, Math.round(totalVehicles / activeRows.length));
    const blackspotCount = Object.values(localityCounts).filter((count) => count >= 5).length;
    const risk = predictRisk({
      weather: topWeather,
      roadType: topRoad,
      timeOfDay: activeRows[0]?.time_of_day,
      vehiclesInvolved: avgVehicles,
      hotspotCount: blackspotCount * 6 + Math.round(totalSeverity / activeRows.length),
    });

    const nearbyBlackspots = Object.entries(localityCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name, count]) => ({ name, count }));

    const weatherInfo = summarizeWeather(topWeather);
    const alerts = [
      `Main weather: ${weatherInfo.label}. ${weatherInfo.note}`,
      `${blackspotCount} black-spot zone${blackspotCount === 1 ? "" : "s"} found near this area.`,
      `Most common road type here: ${topRoad}.`,
      buildTravelAdvice(risk.score, topWeather),
    ];

    return {
      locationLabel: data.location,
      routeLabel: data.route || data.location,
      weather: weatherInfo.label,
      riskLevel: risk.level,
      riskScore: risk.score,
      blackspotCount,
      alerts,
      nearbyBlackspots,
    };
  });

// ---- Predict risk for ad-hoc inputs ----
const riskSchema = z.object({
  weather: z.string().max(50).optional(),
  roadType: z.string().max(50).optional(),
  timeOfDay: z.string().max(50).optional(),
  vehiclesInvolved: z.number().int().min(1).max(20).optional(),
  hotspotCount: z.number().int().min(0).max(10000).optional(),
});
export const predictRiskFn = createServerFn({ method: "POST" })
  .inputValidator((d: z.infer<typeof riskSchema>) => riskSchema.parse(d))
  .handler(async ({ data }) => predictRisk(data));

// ---- Upload parsed CSV rows ----
const uploadSchema = z.object({
  name: z.string().min(1).max(120),
  rows: z
    .array(
      z.object({
        lat: z.number(),
        lng: z.number(),
        city: z.string().min(1).max(100),
        state: z.string().max(100).optional().nullable(),
        country: z.string().min(1).max(100),
        severity: z.number().int().min(1).max(4),
        weather: z.string().max(50).optional().nullable(),
        road_type: z.string().max(50).optional().nullable(),
        time_of_day: z.string().max(50).optional().nullable(),
        vehicles_involved: z.number().int().min(1).max(50).optional(),
        casualties: z.number().int().min(0).max(500).optional(),
      }),
    )
    .min(1)
    .max(5000),
  userId: z.string().uuid(),
});
export const uploadDataset = createServerFn({ method: "POST" })
  .inputValidator((d: z.infer<typeof uploadSchema>) => uploadSchema.parse(d))
  .handler(async ({ data }) => {
    const { data: ds, error: dsErr } = await supabase
      .from("datasets")
      .insert({
        name: data.name,
        source: "upload",
        user_id: data.userId,
        record_count: data.rows.length,
      })
      .select("id")
      .single();
    if (dsErr || !ds) throw new Error(dsErr?.message ?? "Dataset insert failed");

    const enriched = data.rows.map((r) => ({
      ...r,
      dataset_id: ds.id,
      vehicles_involved: r.vehicles_involved ?? 1,
      casualties: r.casualties ?? 0,
    }));
    for (let i = 0; i < enriched.length; i += 500) {
      const { error } = await supabase.from("accidents").insert(enriched.slice(i, i + 500));
      if (error) throw new Error(error.message);
    }
    return { ok: true, datasetId: ds.id, count: enriched.length };
  });
