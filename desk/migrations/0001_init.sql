CREATE TABLE pages (
  id TEXT PRIMARY KEY,
  rev INTEGER NOT NULL,              -- goes up with every save; a stale window can't overwrite a newer one
  title TEXT NOT NULL DEFAULT '',
  doc TEXT,                          -- TipTap JSON
  text TEXT NOT NULL DEFAULT '',     -- plain words, for previews and searching
  shelf TEXT NOT NULL DEFAULT '',
  blurb TEXT NOT NULL DEFAULT '',
  slug TEXT NOT NULL DEFAULT '',     -- the address she chose; empty means "from the title"
  date TEXT NOT NULL,                -- YYYY-MM-DD
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  trashed_at INTEGER,
  published_at INTEGER,
  published_rev INTEGER,
  published_slug TEXT
);
CREATE TABLE images (                -- the bytes themselves are in KV, under the same id
  id TEXT PRIMARY KEY,               -- first 24 hex characters of the sha-256, plus extension
  type TEXT NOT NULL,
  width INTEGER NOT NULL,
  height INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE attempts (              -- login codes waiting to be typed in
  id_hash TEXT PRIMARY KEY,
  code_hash TEXT NOT NULL,
  tries INTEGER NOT NULL DEFAULT 0,
  ip TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX attempts_created ON attempts (created_at);
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
