-- OSAI Defense form submissions.
-- No IP addresses or user agents are stored. Rate limiting happens in memory at the edge.

-- Every submission from every form, exactly as received (minus spam-check fields).
CREATE TABLE submissions (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  kind        TEXT NOT NULL CHECK (kind IN ('signup', 'coalition', 'story', 'contact', 'partner')),
  email       TEXT NOT NULL,
  name        TEXT,
  zip         TEXT,
  consent     INTEGER NOT NULL DEFAULT 0,
  fields      TEXT NOT NULL DEFAULT '{}',  -- JSON: the form's other fields (roles, organization, story, message...)
  page        TEXT,                        -- site page the form was on
  source      TEXT,                        -- which form placement (footer, join, contact...)
  country     TEXT,                        -- two-letter country from Cloudflare, for spam review only
  status      TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'reviewed', 'archived', 'spam')),
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX submissions_kind_created ON submissions (kind, created_at);
CREATE INDEX submissions_email ON submissions (email);

-- The mailing list: one row per email, kept current by every sign-up.
CREATE TABLE supporters (
  email          TEXT PRIMARY KEY,
  zip            TEXT,
  roles          TEXT NOT NULL DEFAULT '[]',  -- JSON array of "I am a..." choices
  consent        INTEGER NOT NULL DEFAULT 1,
  consented_at   TEXT NOT NULL,
  unsubscribed_at TEXT,
  first_source   TEXT,
  last_source    TEXT,
  signups        INTEGER NOT NULL DEFAULT 1,
  created_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
