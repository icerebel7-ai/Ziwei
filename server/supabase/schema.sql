-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Enable vector extension for RAG
CREATE EXTENSION IF NOT EXISTS "vector";

-- Profiles table
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID REFERENCES auth.users ON DELETE CASCADE PRIMARY KEY,
  email TEXT NOT NULL,
  full_name TEXT,
  credits INTEGER DEFAULT 0,
  language TEXT DEFAULT 'zh' CHECK (language IN ('zh', 'en')),
  role TEXT DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  daily_fortune_claimed_at TIMESTAMPTZ,
  invite_code TEXT UNIQUE,
  invited_by UUID REFERENCES auth.users(id),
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

-- Referrals table
CREATE TABLE IF NOT EXISTS public.referrals (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  inviter_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  invitee_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  invite_code TEXT NOT NULL,
  credits_awarded INTEGER NOT NULL DEFAULT 10,
  status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('completed', 'revoked')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT unique_invitee UNIQUE (invitee_id)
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
  display_order INTEGER DEFAULT 0,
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
  provider TEXT NOT NULL DEFAULT 'paddle',
  provider_payment_id TEXT,
  provider_checkout_session_id TEXT,
  provider_product_id TEXT,
  provider_webhook_id TEXT,
  currency TEXT NOT NULL DEFAULT 'USD',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Knowledge base table (for RAG)
CREATE TABLE IF NOT EXISTS public.knowledge_base (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  embedding VECTOR(1536),
  metadata JSONB DEFAULT '{}',
  star_tags TEXT[],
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

-- Blessings table (admin-managed daily blessing pool)
CREATE TABLE IF NOT EXISTS public.blessings (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  content_zh TEXT NOT NULL,
  content_en TEXT NOT NULL,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Almanac cache table (daily AI-generated fortune)
CREATE TABLE IF NOT EXISTS public.almanac_cache (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  fortune_date DATE UNIQUE NOT NULL,
  almanac_data JSONB NOT NULL,
  fortune_text TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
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
ALTER TABLE public.almanac_cache ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blessings ENABLE ROW LEVEL SECURITY;

-- RLS Policies

-- Almanac cache: public read, service insert
CREATE POLICY "Anyone can read almanac" ON public.almanac_cache
  FOR SELECT USING (true);

CREATE POLICY "Service can insert almanac" ON public.almanac_cache
  FOR INSERT WITH CHECK (true);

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

CREATE POLICY "Admin can view all profiles" ON public.profiles
  FOR SELECT TO authenticated USING (public.is_admin());

CREATE POLICY "Admin can update all profiles" ON public.profiles
  FOR UPDATE TO authenticated USING (public.is_admin());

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

CREATE POLICY "Admin can insert examples" ON public.examples
  FOR INSERT TO authenticated WITH CHECK (public.is_admin());

CREATE POLICY "Admin can delete examples" ON public.examples
  FOR DELETE TO authenticated USING (public.is_admin());

-- Payment logs: Users can view their own
CREATE POLICY "Users can view own payments" ON public.payment_logs
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Service can insert payments" ON public.payment_logs
  FOR INSERT TO service_role WITH CHECK (true);

CREATE POLICY "Service can update payments" ON public.payment_logs
  FOR UPDATE TO service_role USING (true) WITH CHECK (true);

CREATE UNIQUE INDEX IF NOT EXISTS idx_payment_logs_provider_payment
  ON public.payment_logs(provider, provider_payment_id)
  WHERE provider_payment_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_payment_logs_provider_checkout
  ON public.payment_logs(provider, provider_checkout_session_id)
  WHERE provider_checkout_session_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_payment_logs_provider_webhook
  ON public.payment_logs(provider, provider_webhook_id)
  WHERE provider_webhook_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.complete_dodo_payment(
  p_payment_id UUID,
  p_user_id UUID,
  p_package_id TEXT,
  p_provider_payment_id TEXT,
  p_provider_webhook_id TEXT,
  p_amount NUMERIC,
  p_currency TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_credits INTEGER;
BEGIN
  UPDATE public.payment_logs
  SET status = 'completed',
      provider_payment_id = p_provider_payment_id,
      provider_webhook_id = p_provider_webhook_id,
      updated_at = NOW()
  WHERE id = p_payment_id
    AND user_id = p_user_id
    AND package_id = p_package_id
    AND provider = 'dodo'
    AND status = 'pending'
    AND amount = p_amount
    AND upper(currency) = upper(p_currency)
    AND (provider_payment_id IS NULL OR provider_payment_id = p_provider_payment_id)
  RETURNING credits INTO v_credits;

  IF v_credits IS NULL THEN RETURN FALSE; END IF;

  UPDATE public.profiles
  SET credits = credits + v_credits,
      updated_at = NOW()
  WHERE id = p_user_id;

  IF NOT FOUND THEN RAISE EXCEPTION 'Profile not found for payment'; END IF;
  RETURN TRUE;
END;
$$;

REVOKE ALL ON FUNCTION public.complete_dodo_payment(UUID, UUID, TEXT, TEXT, TEXT, NUMERIC, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.complete_dodo_payment(UUID, UUID, TEXT, TEXT, TEXT, NUMERIC, TEXT) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_dodo_payment(UUID, UUID, TEXT, TEXT, TEXT, NUMERIC, TEXT) TO service_role;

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

-- Blessings: public read, admin manage
CREATE POLICY "Anyone can read blessings" ON public.blessings
  FOR SELECT USING (true);

CREATE POLICY "Admin can manage blessings" ON public.blessings
  FOR ALL USING (public.is_admin());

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
  ('payment_environment', 'test_mode'),
  ('temperature', '0.7'),
  ('max_tokens', '2000'),
  ('top_p', '0.95')
ON CONFLICT (key) DO NOTHING;

-- Insert default prompt if not exist
INSERT INTO public.prompts (name, content, version, is_active) VALUES
  ('divination', 'You are an expert in Ziwei Doushu (Purple Star Astrology), a traditional Chinese metaphysics system. Based on the user''s question and the drawn star cards, provide a detailed and insightful interpretation.\n\nStar Cards Drawn:\n{stars}\n\nUser Question: {question}\n\nPlease provide:\n1. Overall fortune analysis\n2. Specific guidance based on the combination of stars\n3. Recommendations for today/today''s actions\n\nBe respectful, insightful, and use traditional Ziwei terminology appropriately.', 1, true)
ON CONFLICT DO NOTHING;

-- Insert some example cases
INSERT INTO public.examples (question, interpretation_summary, stars, likes, display_order) VALUES
  ('我的事业运势如何？', '紫微星与天机星组合显示近期有贵人相助，适合开展新项目。武曲星入命，财务上有好消息。', ARRAY['zixuan', 'tianji', 'wuqu'], 42, 1),
  ('今日感情运势如何？', '太阴星照耀，感情运势平稳。贪狼星与天相星相会，单身者有机会遇到心仪对象，已有伴侣者需多沟通。', ARRAY['taiyin', 'tanlang', 'tianxiang'], 38, 2),
  ('考试运程怎么样？', '文昌文曲双星高照，考试运势极佳。天梁星带来稳定发挥，但需注意细节，避免粗心失分。', ARRAY['wenchang', 'wenqu', 'tianliang'], 56, 3),
  ('我想知道当前持仓的股票明天的涨跌情况？', '代表结果的十二长生位结果为沐浴，股票趋势处在成长阶段，未来两个交易日应该会小幅度上涨。武曲星主财帛，天府星守库，整体财运向好。', ARRAY['wuqu', 'tianfu', 'taiyang'], 67, 4),
  ('最近适合跳槽吗？', '七杀星与破军星动荡之象明显，近期变动能量强。天机星化禄入迁移宫，显示外部机会确实存在，但天梁星提醒需谨慎评估风险，建议先拿到新offer再行动。', ARRAY['qisha', 'pojun', 'tianji'], 45, 5),
  ('我和男朋友最近总吵架，感情还能继续吗？', '太阴星化忌入夫妻宫，短期内情绪波动较大。但贪狼星化禄显示双方仍有感情基础，天相星主和合，建议主动沟通、换位思考，下月运势回暖后关系会明显改善。', ARRAY['taiyin', 'tanlang', 'tianxiang'], 89, 6),
  ('下周有个重要面试，能成功吗？', '文昌星入命宫主思维敏捷，表达能力强。左辅右弼双星护驾，显示会有贵人暗中相助。紫微星坐官禄宫，面试成功概率很高，注意着装得体、提前准备即可。', ARRAY['wenchang', 'zuofu', 'youbi'], 73, 7),
  ('今年健康运势怎么样？', '廉贞星入疾厄宫需注意肝火旺盛，天同星提示精神压力较大。建议规律作息，适当运动。天梁星化科有逢凶化吉之象，整体无大碍，注意劳逸结合。', ARRAY['lianzhen', 'tiantong', 'tianliang'], 34, 8)
ON CONFLICT DO NOTHING;
