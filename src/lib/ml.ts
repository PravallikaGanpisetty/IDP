// ML utilities — pure TypeScript implementations.
// Used by server functions to perform black-spot detection (KMeans)
// and risk scoring (decision-tree-style ensemble inspired by Random Forest).

export interface GeoPoint { lat: number; lng: number; weight?: number }
export interface Cluster { id: number; lat: number; lng: number; count: number; severityAvg: number; points: number[] }

// ---- Haversine distance (km) ----
export function haversine(a: GeoPoint, b: GeoPoint): number {
  const R = 6371;
  const toRad = (x: number) => (x * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// ---- KMeans clustering (2D, geographic) ----
// k-means++ init for stable hotspot detection.
export function kmeans(
  points: GeoPoint[],
  k: number,
  opts: { maxIter?: number; seed?: number } = {}
): Cluster[] {
  const maxIter = opts.maxIter ?? 50;
  if (points.length === 0 || k <= 0) return [];
  const K = Math.min(k, points.length);

  // Seeded PRNG (mulberry32)
  let s = opts.seed ?? 42;
  const rand = () => {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  // k-means++ seeding
  const centers: GeoPoint[] = [points[Math.floor(rand() * points.length)]];
  while (centers.length < K) {
    const dists = points.map((p) => Math.min(...centers.map((c) => haversine(p, c) ** 2)));
    const total = dists.reduce((a, b) => a + b, 0);
    if (total === 0) { centers.push(points[Math.floor(rand() * points.length)]); continue; }
    let r = rand() * total;
    let idx = 0;
    for (let i = 0; i < dists.length; i++) { r -= dists[i]; if (r <= 0) { idx = i; break; } }
    centers.push(points[idx]);
  }

  const assignments = new Array(points.length).fill(0);
  for (let iter = 0; iter < maxIter; iter++) {
    let changed = false;
    for (let i = 0; i < points.length; i++) {
      let best = 0; let bestD = Infinity;
      for (let c = 0; c < K; c++) {
        const d = haversine(points[i], centers[c]);
        if (d < bestD) { bestD = d; best = c; }
      }
      if (assignments[i] !== best) { assignments[i] = best; changed = true; }
    }
    // Recompute centers
    const sums = Array.from({ length: K }, () => ({ lat: 0, lng: 0, n: 0 }));
    for (let i = 0; i < points.length; i++) {
      const a = assignments[i];
      sums[a].lat += points[i].lat;
      sums[a].lng += points[i].lng;
      sums[a].n += 1;
    }
    for (let c = 0; c < K; c++) {
      if (sums[c].n > 0) {
        centers[c] = { lat: sums[c].lat / sums[c].n, lng: sums[c].lng / sums[c].n };
      }
    }
    if (!changed) break;
  }

  const clusters: Cluster[] = Array.from({ length: K }, (_, i) => ({
    id: i, lat: centers[i].lat, lng: centers[i].lng, count: 0, severityAvg: 0, points: [],
  }));
  for (let i = 0; i < points.length; i++) {
    const a = assignments[i];
    clusters[a].count += 1;
    clusters[a].severityAvg += points[i].weight ?? 1;
    clusters[a].points.push(i);
  }
  return clusters
    .map((c) => ({ ...c, severityAvg: c.count > 0 ? c.severityAvg / c.count : 0 }))
    .filter((c) => c.count > 0)
    .sort((a, b) => b.count - a.count);
}

// ---- Risk scoring (Random-Forest-style ensemble of decision rules) ----
export interface RiskFeatures {
  weather?: string | null;
  roadType?: string | null;
  timeOfDay?: string | null;
  vehiclesInvolved?: number;
  hotspotCount?: number; // # accidents at the same area
}

export interface RiskResult {
  score: number;            // 0–100
  level: "Low" | "Moderate" | "High" | "Critical";
  factors: string[];
}

// Ten decision-tree votes — averaged like a Random Forest.
function tree1(f: RiskFeatures): number {
  if ((f.weather ?? "").toLowerCase().match(/fog|rain|snow|storm/)) return 75;
  return 30;
}
function tree2(f: RiskFeatures): number {
  if ((f.timeOfDay ?? "").toLowerCase().match(/night|midnight|evening/)) return 70;
  return 35;
}
function tree3(f: RiskFeatures): number {
  if ((f.roadType ?? "").toLowerCase().match(/highway|expressway|national/)) return 80;
  if ((f.roadType ?? "").toLowerCase().match(/urban|street|city/)) return 50;
  return 40;
}
function tree4(f: RiskFeatures): number {
  const v = f.vehiclesInvolved ?? 1;
  if (v >= 4) return 85; if (v === 3) return 65; if (v === 2) return 45; return 25;
}
function tree5(f: RiskFeatures): number {
  const h = f.hotspotCount ?? 0;
  if (h > 50) return 90; if (h > 20) return 70; if (h > 5) return 50; return 25;
}
function tree6(f: RiskFeatures): number {
  if ((f.weather ?? "").toLowerCase().includes("clear") && (f.timeOfDay ?? "").toLowerCase().match(/morning|afternoon/)) return 20;
  return 50;
}
function tree7(f: RiskFeatures): number {
  if ((f.roadType ?? "").toLowerCase().match(/rural|village/)) return 60;
  return 40;
}
function tree8(f: RiskFeatures): number {
  if ((f.timeOfDay ?? "").toLowerCase().match(/rush|peak/)) return 70;
  return 35;
}
function tree9(f: RiskFeatures): number {
  if ((f.weather ?? "").toLowerCase().includes("fog")) return 88;
  return 30;
}
function tree10(f: RiskFeatures): number {
  return Math.min(95, ((f.hotspotCount ?? 0) * 1.2) + ((f.vehiclesInvolved ?? 1) * 8) + 20);
}

export function predictRisk(f: RiskFeatures): RiskResult {
  const votes = [tree1, tree2, tree3, tree4, tree5, tree6, tree7, tree8, tree9, tree10].map((t) => t(f));
  const score = Math.round(votes.reduce((a, b) => a + b, 0) / votes.length);
  const level: RiskResult["level"] =
    score >= 75 ? "Critical" : score >= 55 ? "High" : score >= 35 ? "Moderate" : "Low";

  const factors: string[] = [];
  if ((f.weather ?? "").toLowerCase().match(/fog|rain|snow|storm/)) factors.push(`Adverse weather (${f.weather})`);
  if ((f.timeOfDay ?? "").toLowerCase().match(/night|midnight|evening/)) factors.push(`Low-visibility time (${f.timeOfDay})`);
  if ((f.roadType ?? "").toLowerCase().match(/highway|expressway/)) factors.push(`High-speed road (${f.roadType})`);
  if ((f.vehiclesInvolved ?? 1) >= 3) factors.push(`Multi-vehicle scenario (${f.vehiclesInvolved})`);
  if ((f.hotspotCount ?? 0) > 20) factors.push(`Recurrent black-spot zone (${f.hotspotCount} prior incidents)`);
  if (factors.length === 0) factors.push("No major risk indicators detected");
  return { score, level, factors };
}
