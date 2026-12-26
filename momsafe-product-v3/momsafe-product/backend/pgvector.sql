-- Apply only to verified pgvector PostgreSQL image. Not required for exact-match abstaining development flow.
CREATE EXTENSION IF NOT EXISTS vector;
ALTER TABLE approved_passages ADD COLUMN IF NOT EXISTS embedding vector(1024);
CREATE INDEX IF NOT EXISTS passage_vector_idx ON approved_passages USING hnsw (embedding vector_cosine_ops);
