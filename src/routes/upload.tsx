import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import Papa from "papaparse";
import { AppLayout } from "@/components/AppLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Upload as UploadIcon, FileSpreadsheet, Loader2, CheckCircle2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { uploadDataset } from "@/server/accidents";
import { toast } from "sonner";

export const Route = createFileRoute("/upload")({
  component: UploadPage,
  head: () => ({
    meta: [
      { title: "Upload Dataset — AI Accident Prevention System" },
      {
        name: "description",
        content:
          "Upload your CSV of accident records to run black-spot detection and risk analysis.",
      },
    ],
  }),
});

interface ParsedRow {
  lat: number;
  lng: number;
  city: string;
  state: string | null;
  country: string;
  severity: number;
  weather: string | null;
  road_type: string | null;
  time_of_day: string | null;
  vehicles_involved: number;
  casualties: number;
}

function UploadPage() {
  const navigate = useNavigate();
  const [userId, setUserId] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState("");
  const [rows, setRows] = useState<ParsedRow[] | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (!data.session) navigate({ to: "/auth" });
      else setUserId(data.session.user.id);
    });
  }, [navigate]);

  const handleFile = (f: File | null) => {
    setFile(f);
    setRows(null);
    setParseError(null);
    if (!f) return;
    if (!name) setName(f.name.replace(/\.csv$/i, ""));
    Papa.parse<Record<string, string>>(f, {
      header: true,
      skipEmptyLines: true,
      complete: (res) => {
        try {
          const parsed: ParsedRow[] = res.data.map((r, i) => {
            const lat = parseFloat(r.lat ?? r.latitude ?? "");
            const lng = parseFloat(r.lng ?? r.lon ?? r.longitude ?? "");
            if (isNaN(lat) || isNaN(lng)) throw new Error(`Row ${i + 1}: invalid lat/lng`);
            const sev = Math.max(1, Math.min(4, parseInt(r.severity ?? "2", 10) || 2));
            return {
              lat,
              lng,
              city: (r.city ?? "Unknown").slice(0, 100),
              state: r.state ? r.state.slice(0, 100) : null,
              country: (r.country ?? "Unknown").slice(0, 100),
              severity: sev,
              weather: r.weather ? r.weather.slice(0, 50) : null,
              road_type:
                (r.road_type ?? r.roadtype) ? (r.road_type ?? r.roadtype).slice(0, 50) : null,
              time_of_day:
                (r.time_of_day ?? r.time) ? (r.time_of_day ?? r.time).slice(0, 50) : null,
              vehicles_involved: parseInt(r.vehicles_involved ?? "1", 10) || 1,
              casualties: parseInt(r.casualties ?? "0", 10) || 0,
            };
          });
          if (parsed.length === 0) throw new Error("No rows found");
          if (parsed.length > 5000) throw new Error("Max 5000 rows per upload");
          setRows(parsed);
        } catch (e) {
          setParseError(e instanceof Error ? e.message : "Parse failed");
        }
      },
      error: (e) => setParseError(e.message),
    });
  };

  const submit = async () => {
    if (!rows || !userId) return;
    setUploading(true);
    try {
      const r = await uploadDataset({ data: { name: name || "Untitled", rows, userId } });
      toast.success(`Uploaded ${r.count} records`);
      navigate({ to: "/dashboard" });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  return (
    <AppLayout>
      <div className="max-w-3xl mx-auto p-6 space-y-6">
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.2 }}
        >
          <h1 className="text-3xl md:text-4xl font-bold flex items-center gap-3">
            <UploadIcon className="h-8 w-8 text-primary" /> Upload{" "}
            <span className="text-gradient">Dataset</span>
          </h1>
          <p className="text-muted-foreground mt-1">
            Upload a CSV with place, severity, weather, road, and accident details.
          </p>
        </motion.div>

        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{
            delay: prefersReducedMotion ? 0 : 0.05,
            duration: prefersReducedMotion ? 0 : 0.2,
          }}
          className="glass-strong rounded-xl p-6 space-y-5"
        >
          <div className="space-y-1.5">
            <Label htmlFor="ds-name">Dataset name</Label>
            <Input
              id="ds-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Example: Mumbai Road Data"
              maxLength={120}
            />
          </div>

          <div className="space-y-1.5">
            <Label>CSV file</Label>
            <label className="flex flex-col items-center justify-center border-2 border-dashed border-border rounded-xl p-10 cursor-pointer hover:border-primary/50 transition-colors">
              <FileSpreadsheet className="h-10 w-10 text-muted-foreground mb-3" />
              <span className="text-sm font-medium">
                {file ? file.name : "Click to choose a CSV file"}
              </span>
              <span className="text-xs text-muted-foreground mt-1">Maximum 5000 rows</span>
              <input
                type="file"
                accept=".csv"
                className="hidden"
                onChange={(e) => handleFile(e.target.files?.[0] ?? null)}
              />
            </label>
          </div>

          {parseError && (
            <div className="rounded-lg bg-destructive/10 border border-destructive/30 p-3 text-sm text-destructive">
              {parseError}
            </div>
          )}

          {rows && (
            <div className="rounded-lg bg-success/10 border border-success/30 p-4 flex items-start gap-3">
              <CheckCircle2 className="h-5 w-5 text-success mt-0.5" />
              <div className="text-sm">
                <div className="font-medium text-foreground">Parsed {rows.length} valid rows</div>
                <div className="text-muted-foreground mt-0.5">
                  Sample: {rows[0].city}, {rows[0].country} (severity {rows[0].severity})
                </div>
              </div>
            </div>
          )}

          <Button
            onClick={submit}
            disabled={!rows || uploading}
            className="w-full bg-gradient-primary"
          >
            {uploading ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" /> Uploading…
              </>
            ) : (
              "Upload data"
            )}
          </Button>
        </motion.div>

        <div className="glass rounded-xl p-5 text-sm text-muted-foreground">
          <div className="font-semibold text-foreground mb-2">Sample CSV</div>
          <pre className="text-xs overflow-x-auto bg-background/40 p-3 rounded">{`lat,lng,city,state,country,severity,weather,road_type,time_of_day,vehicles_involved,casualties
19.0760,72.8777,Mumbai,Maharashtra,India,3,Rain,Highway,Evening Rush,2,1
12.9716,77.5946,Bengaluru,Karnataka,India,2,Clear,Urban Street,Morning Rush,1,0`}</pre>
        </div>
      </div>
    </AppLayout>
  );
}
