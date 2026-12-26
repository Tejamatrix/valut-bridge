CREATE TABLE IF NOT EXISTS accounts (
 id uuid PRIMARY KEY, mobile_digest text UNIQUE NOT NULL,
 role text NOT NULL DEFAULT 'patient' CHECK(role IN ('patient','clinician','admin')),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS onboarding_drafts (
 id uuid PRIMARY KEY, token_digest text UNIQUE NOT NULL, payload bytea NOT NULL,
 expires timestamptz NOT NULL, mobile_digest text, otp_digest text,
 otp_expires timestamptz, otp_attempts integer NOT NULL DEFAULT 0, otp_sent timestamptz
);
CREATE TABLE IF NOT EXISTS auth_sessions (
 token_digest text PRIMARY KEY, user_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 expires timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS auth_expiry ON auth_sessions(expires);
CREATE TABLE IF NOT EXISTS patient_vault (
 user_id uuid PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
 payload bytea NOT NULL, revision bigint NOT NULL DEFAULT 0,
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS rate_buckets (
 subject text NOT NULL, action text NOT NULL, window_start timestamptz NOT NULL,
 count integer NOT NULL, PRIMARY KEY(subject,action)
);
CREATE TABLE IF NOT EXISTS approved_documents (
 id uuid PRIMARY KEY, title text NOT NULL, url text NOT NULL, version text NOT NULL,
 licence text NOT NULL, sha256 text NOT NULL, state text NOT NULL CHECK(state IN ('pending','approved','withdrawn')),
 reviewer text, reviewed_at timestamptz,
 CHECK(state <> 'approved' OR (reviewer IS NOT NULL AND reviewed_at IS NOT NULL))
);
CREATE TABLE IF NOT EXISTS approved_passages (
 id uuid PRIMARY KEY, document_id uuid NOT NULL REFERENCES approved_documents(id) ON DELETE CASCADE,
 page int NOT NULL CHECK(page>0), language text NOT NULL CHECK(language IN ('en','te','hi','ta','kn','ml')),
 approved_question text NOT NULL, approved_answer text NOT NULL,
 state text NOT NULL CHECK(state IN ('pending','approved','withdrawn')),
 clinician_reviewer text, language_reviewer text, reviewed_at timestamptz,
 CHECK(state <> 'approved' OR (clinician_reviewer IS NOT NULL AND language_reviewer IS NOT NULL AND reviewed_at IS NOT NULL))
);
ALTER TABLE patient_vault ENABLE ROW LEVEL SECURITY;
ALTER TABLE patient_vault FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS vault_owner ON patient_vault;
CREATE POLICY vault_owner ON patient_vault
 USING (user_id::text = current_setting('momsafe.owner',true))
 WITH CHECK (user_id::text = current_setting('momsafe.owner',true));
