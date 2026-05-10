-- Daily almanac fortune cache table
-- Stores one AI-generated fortune per day to avoid repeated API calls
CREATE TABLE IF NOT EXISTS public.almanac_cache (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  fortune_date DATE UNIQUE NOT NULL,
  almanac_data JSONB NOT NULL,
  fortune_text TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.almanac_cache ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read almanac" ON public.almanac_cache
  FOR SELECT USING (true);

CREATE POLICY "Service can insert almanac" ON public.almanac_cache
  FOR INSERT WITH CHECK (true);
