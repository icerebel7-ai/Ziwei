-- Create blessings table
CREATE TABLE IF NOT EXISTS public.blessings (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  content_zh TEXT NOT NULL,
  content_en TEXT NOT NULL,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.blessings ENABLE ROW LEVEL SECURITY;

-- All users (including anonymous) can read active blessings
CREATE POLICY "Anyone can read blessings" ON public.blessings
  FOR SELECT USING (true);

-- Only admin can manage
CREATE POLICY "Admin can manage blessings" ON public.blessings
  FOR ALL USING (public.is_admin());

-- Seed default blessings
INSERT INTO public.blessings (content_zh, content_en) VALUES
  ('今天的你，值得被世界温柔以待。', 'You deserve to be treated gently by the world today.'),
  ('所有的努力都不会白费，静待花开。', 'All your efforts will pay off. Wait for the flowers to bloom.'),
  ('保持微笑，好运正在路上。', 'Keep smiling, good luck is on the way.'),
  ('你比想象中更强大，勇敢向前吧。', 'You are stronger than you think. Move forward bravely.'),
  ('今日宜放松，给自己一个拥抱。', 'Today is a good day to relax and give yourself a hug.'),
  ('相信直觉，它会带你找到答案。', 'Trust your intuition, it will lead you to the answer.'),
  ('生活不会辜负每一个认真的人。', 'Life never disappoints those who take it seriously.'),
  ('今天适合做一件让自己开心的小事。', 'Today is perfect for doing one small thing that makes you happy.'),
  ('你的善良终将被看见，继续发光。', 'Your kindness will be seen. Keep shining.'),
  ('深呼吸，一切都会好起来的。', 'Take a deep breath, everything will be alright.');
