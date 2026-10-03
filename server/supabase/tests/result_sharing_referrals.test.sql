-- Run after the migration; this file owns its transaction and rolls back all fixtures.
BEGIN;
DO $$
DECLARE a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); old_user uuid:=gen_random_uuid(); d uuid:=gen_random_uuid(); d2 uuid:=gen_random_uuid(); legacy uuid:=gen_random_uuid(); s jsonb; s2 jsonb; before_balance integer; r jsonb;
BEGIN
 INSERT INTO auth.users(id,email,created_at,email_confirmed_at,raw_user_meta_data) VALUES(a,a||'@example.invalid',now(),now(),'{}');
 UPDATE public.profiles SET invite_code='qa'||substr(a::text,1,6) WHERE id=a;
 INSERT INTO auth.users(id,email,created_at,email_confirmed_at,raw_user_meta_data)
 VALUES(b,b||'@example.invalid',now(),NULL,jsonb_build_object('invite_code','qa'||substr(a::text,1,6)));
 IF NOT EXISTS(SELECT 1 FROM public.referrals WHERE invitee_id=b AND status='pending' AND credits_awarded=0) THEN RAISE EXCEPTION 'signup attribution not pending'; END IF;
 SELECT credits INTO before_balance FROM public.profiles WHERE id=a;
 IF before_balance<>0 OR (SELECT credits FROM public.profiles WHERE id=b)<>0 THEN RAISE EXCEPTION 'unverified signup granted credits'; END IF;
 r:=public.complete_referral(a,public.generate_invite_code(b));
 IF r->>'reason'<>'self_referral' THEN RAISE EXCEPTION 'invitation cycle allowed'; END IF;
 r:=public.complete_referral(b,'qa'||substr(a::text,1,6));
 IF r->>'reason'<>'already_invited' THEN RAISE EXCEPTION 'attribution must be immutable'; END IF;
 INSERT INTO auth.users(id,email,created_at,email_confirmed_at,raw_user_meta_data) VALUES(old_user,old_user||'@example.invalid',now()-interval '2 days',now(),'{}');
 r:=public.complete_referral(old_user,'qa'||substr(a::text,1,6));
 IF r->>'reason'<>'not_new_user' THEN RAISE EXCEPTION 'old account eligible'; END IF;
 INSERT INTO auth.users(id,email,created_at,email_confirmed_at,raw_user_meta_data) VALUES(c,c||'@example.invalid',now(),now(),'{}');
 UPDATE public.profiles SET invite_code='qc'||substr(c::text,1,6) WHERE id=c;
 r:=public.complete_referral(c,'qc'||substr(c::text,1,6));
 IF r->>'reason'<>'self_referral' THEN RAISE EXCEPTION 'self invite eligible'; END IF;
 UPDATE auth.users SET email_confirmed_at=now() WHERE id=b;
 IF (SELECT credits FROM public.profiles WHERE id=a)<>before_balance+10 THEN RAISE EXCEPTION 'verified signup did not reward inviter'; END IF;
 IF (SELECT credits FROM public.profiles WHERE id=b)<>0 THEN RAISE EXCEPTION 'invitee received signup credits'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.referrals WHERE invitee_id=b AND status='completed' AND credits_awarded=10 AND qualifying_divination_id IS NULL) THEN RAISE EXCEPTION 'referral not completed at signup'; END IF;
 UPDATE auth.users SET email_confirmed_at=now() WHERE id=b;
 IF (SELECT count(*) FROM public.credit_lots WHERE user_id=a AND source_kind='referral_reward')<>1 THEN RAISE EXCEPTION 'repeat verification granted credits'; END IF;
 INSERT INTO public.divinations(id,user_id,question,cards,interpretation) VALUES(d,b,'private question',ARRAY['紫微|正位'],'server interpretation');
 INSERT INTO public.divinations(id,user_id,question,cards,interpretation,created_at) VALUES(legacy,b,'legacy',ARRAY['天机'],'legacy reading',(SELECT value::timestamptz-interval '1 second' FROM public.ai_configs WHERE key='credit_v2_started_at'));
 s:=public.create_result_share(b,legacy,false,'zh');
 IF s#>>'{snapshot,interpretation}'<>'legacy reading' THEN RAISE EXCEPTION 'trusted historical reading unavailable'; END IF;
 BEGIN
   PERFORM public.create_result_share(b,d,false,'zh');
   RAISE EXCEPTION 'unpaid reading shared';
 EXCEPTION WHEN SQLSTATE '22023' THEN NULL; END;
 BEGIN
   PERFORM public.consume_credits(b,10,d::text); RAISE EXCEPTION 'insufficient balance accepted';
 EXCEPTION WHEN raise_exception THEN
   IF SQLERRM <> 'Insufficient credits' THEN RAISE; END IF;
 END;
 IF (SELECT credits FROM public.profiles WHERE id=a)<>before_balance+10 THEN RAISE EXCEPTION 'failed consumption changed reward'; END IF;
 INSERT INTO public.credit_lots(user_id,source_kind,original_credits,available_credits,idempotency_key) VALUES(b,'service_compensation',10,10,'qa:first:'||b);
 UPDATE public.profiles SET credits=credits+10 WHERE id=b;
 PERFORM public.consume_credits(b,10,d::text);
 IF (SELECT credits FROM public.profiles WHERE id=a)<>before_balance+10 THEN RAISE EXCEPTION 'reward not 10'; END IF;
 IF (SELECT count(*) FROM public.credit_lots WHERE user_id=a AND source_kind='referral_reward')<>1 THEN RAISE EXCEPTION 'reward lot missing'; END IF;
 -- A second completed draw must not produce a second reward.
 INSERT INTO public.credit_lots(user_id,source_kind,original_credits,available_credits,idempotency_key) VALUES(b,'service_compensation',20,20,'qa:'||b);
 UPDATE public.profiles SET credits=credits+20 WHERE id=b;
 INSERT INTO public.divinations(id,user_id,question,cards,interpretation) VALUES(d2,b,'second',ARRAY['天机'],'second reading');
 PERFORM public.consume_credits(b,10,d2::text);
 PERFORM public.consume_credits(b,10,d2::text);
 IF (SELECT credits FROM public.profiles WHERE id=a)<>before_balance+10 THEN RAISE EXCEPTION 'duplicate reward'; END IF;
 r:=public.get_referral_stats(a);
 IF (r->>'total_credits_earned')::integer<>10 OR (r->>'completed_referrals')::integer<>1 OR r#>'{referrals,0,invitee_id}' IS NOT NULL THEN RAISE EXCEPTION 'stats incorrect or expose identity'; END IF;
 s:=public.create_result_share(b,d,true,'zh');
 s2:=public.create_result_share(b,d,true,'zh');
 IF s->>'token'<>s2->>'token' THEN RAISE EXCEPTION 'duplicate share not idempotent'; END IF;
 IF s#>>'{snapshot,question}'<>'private question' THEN RAISE EXCEPTION 'question missing'; END IF;
 UPDATE public.divinations SET interpretation='changed source' WHERE id=d;
 IF (SELECT snapshot->>'interpretation' FROM public.result_shares WHERE token=(s->>'token')::uuid)<>'server interpretation' THEN RAISE EXCEPTION 'snapshot mutable'; END IF;
 s2:=public.create_result_share(b,d,false,'zh');
 IF s2#>>'{snapshot,question}' IS NOT NULL THEN RAISE EXCEPTION 'question leaked'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.result_shares WHERE token=(s->>'token')::uuid AND revoked_at IS NOT NULL) THEN RAISE EXCEPTION 'privacy did not revoke old link'; END IF;
 BEGIN
   PERFORM public.create_result_share(c,d,false,'zh'); RAISE EXCEPTION 'other owner shared';
 EXCEPTION WHEN SQLSTATE 'P0002' THEN NULL; END;
 IF has_table_privilege('authenticated','public.divinations','INSERT') OR has_table_privilege('authenticated','public.referrals','INSERT') THEN RAISE EXCEPTION 'forgery permissions'; END IF;
 IF has_column_privilege('authenticated','public.profiles','invited_by','UPDATE') OR has_column_privilege('authenticated','public.profiles','invite_code','UPDATE') THEN RAISE EXCEPTION 'attribution writable'; END IF;
 IF has_table_privilege('authenticated','public.referrals','SELECT') THEN RAISE EXCEPTION 'invitee identity visible'; END IF;
 IF has_table_privilege('anon','public.result_shares','SELECT') OR has_table_privilege('authenticated','public.result_shares','SELECT') THEN RAISE EXCEPTION 'token enumeration'; END IF;
 IF has_function_privilege('authenticated','public.complete_referral(uuid,text)','EXECUTE') OR has_function_privilege('anon','public.create_result_share(uuid,uuid,boolean,text)','EXECUTE') OR has_function_privilege('authenticated','public.claim_signup_trial()','EXECUTE') THEN RAISE EXCEPTION 'privileged rpc exposed'; END IF;
END $$;
SELECT 'sharing/referral assertions passed' AS result;
ROLLBACK;
