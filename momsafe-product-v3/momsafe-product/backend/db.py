"""Encrypted, PostgreSQL-backed data plane. No plaintext patient fields in tables."""
import os, json, base64, secrets, hashlib, hmac
from contextlib import contextmanager
from pathlib import Path
from uuid import UUID
import psycopg
from psycopg.rows import dict_row
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
if os.getenv("MOMSAFE_MODE","development") != "development":
    raise RuntimeError("Patient release locked: independent clinical, language and security approvals required.")
def key(name):
    raw=os.getenv(name)
    if not raw: raise RuntimeError(f"Configure {name}; no fallback key.")
    result=base64.urlsafe_b64decode(raw + "=" * (-len(raw) % 4))
    if len(result)!=32: raise RuntimeError(f"{name} must decode to 32 bytes.")
    return result
ENC=key("MOMSAFE_ENCRYPTION_KEY")
MAC=key("MOMSAFE_HMAC_KEY")
if ENC==MAC:raise RuntimeError("Encryption and digest keys must be different.")
DSN=os.environ["MOMSAFE_DATABASE_URL"]
def digest(kind,value):return hmac.new(MAC,(kind+":"+value).encode(),hashlib.sha256).hexdigest()
def token():return secrets.token_urlsafe(32)
def encrypt(section,identity,value):
    nonce=secrets.token_bytes(12)
    return b"\x01"+nonce+AESGCM(ENC).encrypt(nonce,json.dumps(value,ensure_ascii=False,separators=(",",":")).encode(),f"{section}:{identity}:v1".encode())
def decrypt(section,identity,payload):
    p=bytes(payload)
    if p[0]!=1:raise RuntimeError("Unknown encryption version")
    return json.loads(AESGCM(ENC).decrypt(p[1:13],p[13:],f"{section}:{identity}:v1".encode()))
@contextmanager
def db():
    with psycopg.connect(DSN,row_factory=dict_row,connect_timeout=5) as conn:
        yield conn
def set_owner(c,uid):
    # Local setting scoped to transaction; RLS denies other rows.
    c.execute("SELECT set_config('momsafe.owner',%s,true)",(str(uid),))
def get_vault(c,uid,lock=False):
    set_owner(c,uid)
    r=c.execute("SELECT payload,revision FROM patient_vault WHERE user_id=%s"+(" FOR UPDATE" if lock else ""),(uid,)).fetchone()
    if not r:raise RuntimeError("Vault missing")
    return decrypt("vault",uid,r["payload"])
def save_vault(c,uid,value):
    c.execute("UPDATE patient_vault SET payload=%s,revision=revision+1,updated_at=now() WHERE user_id=%s",(encrypt("vault",uid,value),uid))
def limit(c,subject,action,max_count,seconds):
    r=c.execute("""INSERT INTO rate_buckets(subject,action,window_start,count) VALUES(%s,%s,now(),1)
      ON CONFLICT(subject,action) DO UPDATE SET count=CASE WHEN rate_buckets.window_start < now()-(%s * interval '1 second') THEN 1 ELSE rate_buckets.count+1 END,
      window_start=CASE WHEN rate_buckets.window_start < now()-(%s * interval '1 second') THEN now() ELSE rate_buckets.window_start END RETURNING count""",(subject,action,seconds,seconds)).fetchone()
    return r["count"]<=max_count
