import { createFileRoute, Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { ArrowRight, Shield, BrainCircuit, MapPin, BarChart3, Zap, Globe2, CheckCircle } from "lucide-react";
import { AppLayout } from "@/components/AppLayout";
import { Button } from "@/components/ui/button";
import { useEffect, useState } from "react";
import { seedDataset, getStats } from "@/server/accidents";
import { useReducedMotion } from "framer-motion";

export const Route = createFileRoute("/")({
  component: Index,
  head: () => ({
    meta: [
      { title: "AI-Based Accident Prevention & Black Spot Detection System" },
      {
        name: "description",
        content:
          "Predict accidents, detect black spots, save lives. AI-powered platform with KMeans clustering and ensemble risk models for India and global cities.",
      },
    ],
  }),
});

function Index() {
  const [stats, setStats] = useState<{ total: number; totalCasualties: number } | null>(null);
  const [seeding, setSeeding] = useState(false);
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    (async () => {
      const s = await getStats();
      if (s.total === 0) {
        setSeeding(true);
        await seedDataset();
        setSeeding(false);
      }
      const s2 = await getStats();
      setStats({ total: s2.total, totalCasualties: s2.totalCasualties });
    })().catch(console.error);
  }, []);

  return (
    <AppLayout>
      {/* Hero */}
      <section className="relative overflow-hidden bg-gradient-hero">
        <div className="absolute inset-0 opacity-30 pointer-events-none" aria-hidden>
          <div className="absolute top-20 left-10 h-72 w-72 rounded-full bg-primary/30 blur-3xl" />
          <div className="absolute bottom-10 right-10 h-96 w-96 rounded-full bg-accent/20 blur-3xl" />
        </div>
        <div className="relative max-w-6xl mx-auto px-6 py-20 md:py-28">
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.35 }}
            className="inline-flex items-center gap-2 glass rounded-full px-4 py-1.5 text-xs font-medium text-primary mb-6"
          >
            <Zap className="h-3.5 w-3.5" /> Powered by KMeans + Ensemble Risk AI
          </motion.div>
          <motion.h1
            initial={prefersReducedMotion ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: prefersReducedMotion ? 0 : 0.4,
              delay: prefersReducedMotion ? 0 : 0.05,
            }}
            className="text-4xl md:text-6xl font-bold leading-tight tracking-tight"
          >
            <span className="text-gradient">AI-Based Accident Prevention</span>
            <br />
            <span className="text-foreground">and Black Spot Detection System</span>
          </motion.h1>
          <motion.p
            initial={prefersReducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{
              delay: prefersReducedMotion ? 0 : 0.1,
              duration: prefersReducedMotion ? 0 : 0.35,
            }}
            className="mt-6 max-w-2xl text-lg text-muted-foreground"
          >
            Find risky roads, see accident heatmaps, and check danger levels using accident data
            from India and major cities around the world.
          </motion.p>
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              delay: prefersReducedMotion ? 0 : 0.15,
              duration: prefersReducedMotion ? 0 : 0.25,
            }}
            className="mt-10 flex flex-wrap gap-4"
          >
            <Link to="/dashboard">
              <Button size="lg" className="bg-gradient-primary hover:opacity-90 shadow-glow">
                Open Dashboard <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </Link>
            <Link to="/results">
              <Button size="lg" variant="outline" className="glass">
                Detect Black Spots
              </Button>
            </Link>
          </motion.div>

          {/* Stats strip */}
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              delay: prefersReducedMotion ? 0 : 0.2,
              duration: prefersReducedMotion ? 0 : 0.25,
            }}
            className="mt-14 grid grid-cols-2 md:grid-cols-4 gap-4"
          >
            {[
              {
                label: "Records Analyzed",
                value: seeding ? "Seeding…" : (stats?.total ?? 0).toLocaleString(),
              },
              {
                label: "Casualties Tracked",
                value: (stats?.totalCasualties ?? 0).toLocaleString(),
              },
              { label: "Cities Mapped", value: "120+" },
              { label: "Countries", value: "30+" },
            ].map((s, i) => (
              <div key={i} className="glass rounded-xl p-5">
                <div className="text-xs uppercase tracking-wider text-muted-foreground">
                  {s.label}
                </div>
                <div className="text-2xl md:text-3xl font-bold mt-1 text-gradient">{s.value}</div>
              </div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* Features */}
      <section className="max-w-6xl mx-auto px-6 py-20">
        <div className="text-center mb-12">
          <h2 className="text-3xl md:text-4xl font-bold">
            Built to <span className="text-gradient">save lives</span>
          </h2>
          <p className="mt-3 text-muted-foreground max-w-2xl mx-auto">
            Turn accident data into clear road safety insights.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            {
              icon: BrainCircuit,
              title: "Black spot detection",
              desc: "The system groups accident points and finds places with repeated crashes.",
            },
            {
              icon: BarChart3,
              title: "Risk prediction",
              desc: "It checks weather, road type, time, and traffic pattern to estimate danger.",
            },
            {
              icon: MapPin,
              title: "Live map",
              desc: "Search a city, state, or country and view risky areas on the map.",
            },
            {
              icon: Globe2,
              title: "India + world data",
              desc: "The app starts with records from India and many major cities worldwide.",
            },
            {
              icon: Shield,
              title: "Safe sign in",
              desc: "Users can sign in with email and password and keep uploaded data linked to their account.",
            },
            {
              icon: Zap,
              title: "Quick insights",
              desc: "Charts and alerts update when you search a place or upload new data.",
            },
          ].map((f, i) => (
            <motion.div
              key={i}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{
                duration: prefersReducedMotion ? 0 : 0.25,
                delay: prefersReducedMotion ? 0 : i * 0.03,
              }}
              className="glass rounded-xl p-6 hover-lift"
            >
              <div className="h-12 w-12 rounded-lg bg-gradient-primary flex items-center justify-center mb-4 shadow-glow">
                <f.icon className="h-6 w-6 text-primary-foreground" />
              </div>
              <h3 className="font-semibold text-lg mb-2">{f.title}</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">{f.desc}</p>
            </motion.div>
          ))}
        </div>

        <div className="mt-16 glass-strong rounded-2xl p-8 md:p-12 text-center shadow-elegant">
          <h3 className="text-2xl md:text-3xl font-bold mb-3">Start checking road safety</h3>
          <p className="text-muted-foreground mb-6">
            Open the dashboard or find black spots for any place.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <Link to="/dashboard">
              <Button size="lg" className="bg-gradient-primary">
                View Dashboard
              </Button>
            </Link>
            <Link to="/map">
              <Button size="lg" variant="outline" className="glass">
                Live Heatmap
              </Button>
            </Link>
          </div>
        </div>

        <div className="mt-16 glass rounded-2xl p-8 md:p-12 shadow-elegant">
          <h3 className="text-2xl md:text-3xl font-bold mb-6 text-center">Local Development Setup</h3>
          <div className="space-y-4 text-sm text-muted-foreground">
            <div className="flex items-start gap-3">
              <CheckCircle className="h-5 w-5 text-green-500 mt-0.5" />
              <div>
                <strong>.env file created:</strong> Contains Supabase credentials for database access.
              </div>
            </div>
            <div className="flex items-start gap-3">
              <CheckCircle className="h-5 w-5 text-green-500 mt-0.5" />
              <div>
                <strong>Dependencies installed:</strong> Using npm with legacy peer deps for React compatibility.
              </div>
            </div>
            <div className="flex items-start gap-3">
              <CheckCircle className="h-5 w-5 text-green-500 mt-0.5" />
              <div>
                <strong>Dev server running:</strong> Available at http://localhost:8082/ and http://192.168.10.12:8082/
              </div>
            </div>
            <div className="flex items-start gap-3">
              <CheckCircle className="h-5 w-5 text-green-500 mt-0.5" />
              <div>
                <strong>Search persistence:</strong> Queries are saved in localStorage across sessions.
              </div>
            </div>
            <div className="flex items-start gap-3">
              <CheckCircle className="h-5 w-5 text-green-500 mt-0.5" />
              <div>
                <strong>Seed data button:</strong> Available on Dashboard and Map pages to populate database.
              </div>
            </div>
            <div className="flex items-start gap-3">
              <CheckCircle className="h-5 w-5 text-green-500 mt-0.5" />
              <div>
                <strong>Error diagnostics:</strong> Search errors are displayed in the UI.
              </div>
            </div>
          </div>
        </div>
      </section>
    </AppLayout>
  );
}
