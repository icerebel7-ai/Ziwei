"""Rebuild repository schema in the explicitly authorized, empty staging project.

No production credentials, data copies, destructive reset, or local Docker.
"""
from pathlib import Path
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parent.parent
PROJECT = "nxugldclbeeuhkwoyewg"
BASE = ROOT / "server/supabase"
# schema.sql already includes the almanac/blessing tables and policies. Historical
# filenames predate strict timestamp conventions; use dependency order explicitly.
MIGRATIONS = [
    "20260514_referral_system.sql",
    "20260517_payment_credits.sql",
    "20260520_articles.sql",
    "20260520000001_articles_seed.sql",
    "20260521_referral_inviter_name.sql",
    "20260827_dodo_payments.sql",
    "20260828_payment_environment.sql",
    "20260901_credit_ledger.sql",
    "20260901122956_harden_credit_functions.sql",
    "20260901153148_payment_flow_v2.sql",
    "20260902042017_support_adaptive_payment_currency.sql",
    "20260904150609_replace_examples_with_bilingual_daily_cases.sql",
    "20260907044256_admin_analytics_v1.sql",
    "20260907120551_analytics_events_v2.sql",
    "20260909141432_restore_public_article_reads.sql",
    "20260910024352_analytics_uid_v3.sql",
    "20260910153459_result_sharing_referral_rewards.sql",
]

sql = """BEGIN;
DO $$ BEGIN
  IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public') THEN
    RAISE EXCEPTION 'Refusing bootstrap: staging public schema must be empty';
  END IF;
END $$;
"""
sql += (BASE / "schema.sql").read_text() + "\n"
for name in MIGRATIONS:
    if name == "20260904150609_replace_examples_with_bilingual_daily_cases.sql":
        # The current schema already contains names this historical migration
        # creates. Remove only those duplicates; the migration recreates them
        # within this same transaction.
        sql += """ALTER TABLE public.examples
          DROP CONSTRAINT examples_locale_check,
          DROP CONSTRAINT examples_locale_source_case_id_key,
          DROP CONSTRAINT examples_pair_id_locale_key;\n"""
    sql += "\n-- Repository migration: " + name + "\n"
    sql += (BASE / "migrations" / name).read_text() + "\n"
sql += "COMMIT;"

with tempfile.NamedTemporaryFile(mode="w", suffix=".sql") as file:
    file.write(sql)
    file.flush()
    subprocess.run([
        "supabase", "db", "query", "--linked", "--project-ref", PROJECT,
        "--file", file.name,
    ], cwd=ROOT, check=True)
