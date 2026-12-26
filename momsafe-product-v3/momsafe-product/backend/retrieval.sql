-- Internal, non-clinical help and typed record routes. Never mix with clinical passages.
CREATE TABLE IF NOT EXISTS help_intents (
 id text PRIMARY KEY,
 language text NOT NULL CHECK(language IN ('en','te','hi','ta','kn','ml')),
 topic text NOT NULL,
 kind text NOT NULL CHECK(kind IN ('guide','record')),
 canonical_question text NOT NULL,
 answer text,
 page integer CHECK(page>0),
 version text NOT NULL,
 CHECK((kind='guide' AND answer IS NOT NULL AND page IS NOT NULL) OR
       (kind='record' AND answer IS NULL AND page IS NULL)),
 UNIQUE(language,topic)
);
CREATE TABLE IF NOT EXISTS help_aliases (
 language text NOT NULL,
 normalized text NOT NULL,
 intent_id text NOT NULL REFERENCES help_intents(id) ON DELETE CASCADE,
 grams text[] NOT NULL,
 PRIMARY KEY(language,normalized)
);
CREATE INDEX IF NOT EXISTS help_alias_grams_idx ON help_aliases USING gin(grams);
CREATE INDEX IF NOT EXISTS help_alias_intent_idx ON help_aliases(intent_id);
