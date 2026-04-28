-- PROFILES
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "profiles_select_own" ON public.profiles FOR SELECT TO authenticated USING (auth.uid() = id);
CREATE POLICY "profiles_update_own" ON public.profiles FOR UPDATE TO authenticated USING (auth.uid() = id);
CREATE POLICY "profiles_insert_own" ON public.profiles FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);

-- Auto-create profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'display_name', split_part(NEW.email,'@',1)));
  RETURN NEW;
END; $$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- DATASETS
CREATE TABLE public.datasets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  record_count INTEGER NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT 'upload', -- 'seed' | 'upload'
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.datasets ENABLE ROW LEVEL SECURITY;
CREATE POLICY "datasets_select_all" ON public.datasets FOR SELECT USING (true);
CREATE POLICY "datasets_insert_auth" ON public.datasets FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id OR user_id IS NULL);
CREATE POLICY "datasets_update_own" ON public.datasets FOR UPDATE TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "datasets_delete_own" ON public.datasets FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- ACCIDENTS
CREATE TABLE public.accidents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dataset_id UUID REFERENCES public.datasets(id) ON DELETE CASCADE,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  city TEXT NOT NULL,
  state TEXT,
  country TEXT NOT NULL,
  severity INTEGER NOT NULL CHECK (severity BETWEEN 1 AND 4),
  weather TEXT,
  road_type TEXT,
  time_of_day TEXT,
  vehicles_involved INTEGER NOT NULL DEFAULT 1,
  casualties INTEGER NOT NULL DEFAULT 0,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.accidents ENABLE ROW LEVEL SECURITY;
CREATE POLICY "accidents_select_all" ON public.accidents FOR SELECT USING (true);
CREATE POLICY "accidents_insert_auth" ON public.accidents FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "accidents_delete_own_dataset" ON public.accidents FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.datasets d WHERE d.id = dataset_id AND d.user_id = auth.uid()));

CREATE INDEX accidents_country_idx ON public.accidents(country);
CREATE INDEX accidents_city_idx ON public.accidents(city);
CREATE INDEX accidents_state_idx ON public.accidents(state);
CREATE INDEX accidents_severity_idx ON public.accidents(severity);
CREATE INDEX accidents_geo_idx ON public.accidents(lat, lng);