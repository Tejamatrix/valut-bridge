"""Apply schema as migration owner; application role is intentionally not owner."""
import os, psycopg
from psycopg import sql
from pathlib import Path
from .retrieval import seed
def run():
    url=os.environ["MOMSAFE_ADMIN_DATABASE_URL"]
    password=os.environ["MOMSAFE_APP_DB_PASSWORD"]
    if len(password)<16:raise RuntimeError("Use a generated app database password")
    with psycopg.connect(url) as c:
        c.execute(Path(__file__).with_name("schema.sql").read_text())
        c.execute(Path(__file__).with_name("retrieval.sql").read_text())
        seed(c)
        # Runtime role never owns schema/tables and cannot bypass RLS.
        if not c.execute("SELECT 1 FROM pg_roles WHERE rolname='momsafe_app'").fetchone():
            c.execute(sql.SQL("CREATE ROLE momsafe_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS PASSWORD {}").format(sql.Literal(password)))
        else:c.execute(sql.SQL("ALTER ROLE momsafe_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS PASSWORD {}").format(sql.Literal(password)))
        c.execute("GRANT USAGE ON SCHEMA public TO momsafe_app")
        c.execute("GRANT SELECT,INSERT,UPDATE,DELETE ON accounts,onboarding_drafts,auth_sessions,patient_vault,rate_buckets TO momsafe_app")
        c.execute("REVOKE ALL ON approved_documents,approved_passages FROM momsafe_app")
        c.execute("GRANT SELECT ON help_intents,help_aliases TO momsafe_app")
        if os.getenv("MOMSAFE_ENABLE_PGVECTOR")=="1":c.execute(Path(__file__).with_name("pgvector.sql").read_text())
    print("Database schema applied; app role scoped and RLS enabled.")
if __name__=="__main__":run()
