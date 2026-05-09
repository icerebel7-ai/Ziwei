-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Enable vector extension for RAG
CREATE EXTENSION IF NOT EXISTS "vector";

-- Profiles table
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID REFERENCES auth.users ON DELETE CASCADE PRIMARY KEY,
  email TEXT NOT NULL,
  full_name TEXT,
  credits INTEGER DEFAULT 100,
  language TEXT DEFAULT 'zh' CHECK (language IN ('zh', 'en')),
  role TEXT DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  daily_fortune_claimed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Divinations table
CREATE TABLE IF NOT EXISTS public.divinations (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  question TEXT NOT NULL,
  cards TEXT[] NOT NULL,
  interpretation TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Daily fortunes table
CREATE TABLE IF NOT EXISTS public.daily_fortunes (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  stars TEXT[] NOT NULL,
  message TEXT NOT NULL,
  claimed_at TIMESTAMPTZ DEFAULT NOW()
);

-- Examples table (for showcase)
CREATE TABLE IF NOT EXISTS public.examples (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  question TEXT NOT NULL,
  interpretation_summary TEXT NOT NULL,
  stars TEXT[] NOT NULL,
  likes INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Payment logs table
CREATE TABLE IF NOT EXISTS public.payment_logs (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  package_id TEXT NOT NULL,
  amount DECIMAL(10, 2) NOT NULL,
  credits INTEGER NOT NULL,
  status TEXT DEFAULT 'pending',
  paddle_transaction_id TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Knowledge base table (for RAG)
CREATE TABLE IF NOT EXISTS public.knowledge_base (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  embedding VECTOR(1536),
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Prompts table
CREATE TABLE IF NOT EXISTS public.prompts (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  name TEXT NOT NULL,
  content TEXT NOT NULL,
  version INTEGER DEFAULT 1,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- AI configs table
CREATE TABLE IF NOT EXISTS public.ai_configs (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  key TEXT UNIQUE NOT NULL,
  value TEXT NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create index for vector similarity search
CREATE INDEX IF NOT EXISTS knowledge_base_embedding_idx ON public.knowledge_base USING ivfflat (embedding vector_cosine_ops);

-- Enable Row Level Security
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.divinations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_fortunes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.examples ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.knowledge_base ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.prompts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_configs ENABLE ROW LEVEL SECURITY;

-- RLS Policies

-- Helper function to check if current user is admin
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Profiles: Users can read/update their own profile
CREATE POLICY "Users can view own profile" ON public.profiles
  FOR SELECT USING (auth.uid() = id);

CREATE POLICY "Users can insert own profile" ON public.profiles
  FOR INSERT WITH CHECK (auth.uid() = id);

CREATE POLICY "Users can update own profile" ON public.profiles
  FOR UPDATE USING (auth.uid() = id);

-- Divinations: Users can only access their own
CREATE POLICY "Users can view own divinations" ON public.divinations
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own divinations" ON public.divinations
  FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Daily fortunes: Users can only access their own
CREATE POLICY "Users can view own fortunes" ON public.daily_fortunes
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own fortunes" ON public.daily_fortunes
  FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Examples: Public read
CREATE POLICY "Anyone can view examples" ON public.examples
  FOR SELECT USING (true);

CREATE POLICY "Anyone can like examples" ON public.examples
  FOR UPDATE USING (true);

-- Payment logs: Users can view their own
CREATE POLICY "Users can view own payments" ON public.payment_logs
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Service can insert payments" ON public.payment_logs
  FOR INSERT WITH CHECK (true);

CREATE POLICY "Service can update payments" ON public.payment_logs
  FOR UPDATE USING (true);

-- Knowledge base: Admin only
CREATE POLICY "Admin can manage knowledge base" ON public.knowledge_base
  FOR ALL USING (public.is_admin());

CREATE POLICY "Authenticated users can read knowledge base" ON public.knowledge_base
  FOR SELECT USING (auth.role() = 'authenticated');

-- Prompts: Admin only
CREATE POLICY "Admin can manage prompts" ON public.prompts
  FOR ALL USING (public.is_admin());

CREATE POLICY "Authenticated users can read prompts" ON public.prompts
  FOR SELECT USING (auth.role() = 'authenticated');

-- AI configs: Admin only
CREATE POLICY "Admin can manage configs" ON public.ai_configs
  FOR ALL USING (public.is_admin());

CREATE POLICY "Authenticated users can read configs" ON public.ai_configs
  FOR SELECT USING (auth.role() = 'authenticated');

-- Function to handle new user signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name')
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger for new user
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Insert default AI configs if not exist
INSERT INTO public.ai_configs (key, value) VALUES
  ('temperature', '0.7'),
  ('max_tokens', '2000'),
  ('top_p', '0.95')
ON CONFLICT (key) DO NOTHING;

-- Insert default prompt if not exist
INSERT INTO public.prompts (name, content, version, is_active) VALUES
  ('divination', 'You are an expert in Ziwei Doushu (Purple Star Astrology), a traditional Chinese metaphysics system. Based on the user''s question and the drawn star cards, provide a detailed and insightful interpretation.\n\nStar Cards Drawn:\n{stars}\n\nUser Question: {question}\n\nPlease provide:\n1. Overall fortune analysis\n2. Specific guidance based on the combination of stars\n3. Recommendations for today/today''s actions\n\nBe respectful, insightful, and use traditional Ziwei terminology appropriately.', 1, true)
ON CONFLICT DO NOTHING;

-- Insert some example cases
INSERT INTO public.examples (question, interpretation_summary, stars, likes) VALUES
  ('我的事业运势如何？', '紫微星与天机星组合显示近期有贵人相助，适合开展新项目。武曲星入命，财务上有好消息。', ARRAY['zixuan', 'tianji', 'wuqu'], 42),
  ('今日感情运势如何？', '太阴星照耀，感情运势平稳。贪狼星与天相星相会，单身者有机会遇到心仪对象，已有伴侣者需多沟通。', ARRAY['taiyin', 'tanlang', 'tianxiang'], 38),
  ('考试运程怎么样？', '文昌文曲双星高照，考试运势极佳。天梁星带来稳定发挥，但需注意细节，避免粗心失分。', ARRAY['wenchang', 'wenqu', 'tianliang'], 56)
ON CONFLICT DO NOTHING;
