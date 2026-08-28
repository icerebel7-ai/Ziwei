-- Admin-controlled Dodo environment. Test mode remains the safe default.
INSERT INTO public.ai_configs (key, value)
VALUES ('payment_environment', 'test_mode')
ON CONFLICT (key) DO NOTHING;
