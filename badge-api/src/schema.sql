-- Badgebeheer voor een datacenter: volledig schema (SQLite)
--
--   companies 1 ── n users (clients)
--   companies 1 ── n server_rooms n ── 1 halls n ── 1 datacenters
--   companies 1 ── n badge_owners n ── n server_rooms   (via badge_access)
--   server_rooms 1 ── n scanners 1 ── n access_logs

CREATE TABLE IF NOT EXISTS companies (
  id         INTEGER PRIMARY KEY,
  name       TEXT NOT NULL UNIQUE,
  vat_number TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS datacenters (
  id         INTEGER PRIMARY KEY,
  name       TEXT NOT NULL UNIQUE,
  city       TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- Een zaal hoort bij één datacenter.
CREATE TABLE IF NOT EXISTS halls (
  id            INTEGER PRIMARY KEY,
  datacenter_id INTEGER NOT NULL REFERENCES datacenters(id) ON DELETE RESTRICT,
  name          TEXT NOT NULL,
  UNIQUE (datacenter_id, name)
);

-- Een serverruimte ligt in één zaal en is van één company.
-- Zo heeft een company ruimtes in meerdere zalen, verspreid over meerdere datacenters.
CREATE TABLE IF NOT EXISTS server_rooms (
  id         INTEGER PRIMARY KEY,
  hall_id    INTEGER NOT NULL REFERENCES halls(id) ON DELETE RESTRICT,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
  name       TEXT NOT NULL,
  UNIQUE (hall_id, name)
);
CREATE INDEX IF NOT EXISTS idx_rooms_company ON server_rooms(company_id);

-- Iedereen die kan inloggen. company_id is enkel ingevuld bij een client of een badgeowner.
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  name          TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('superadmin', 'noc', 'security', 'client', 'badgeowner')),
  company_id    INTEGER REFERENCES companies(id) ON DELETE RESTRICT,
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  -- Een client en een badgeowner horen altijd bij een company, de andere rollen nooit.
  CHECK ((role IN ('client', 'badgeowner')) = (company_id IS NOT NULL))
);

-- De persoon met de badge. user_id is ingevuld als die persoon ook kan inloggen.
CREATE TABLE IF NOT EXISTS badge_owners (
  id           INTEGER PRIMARY KEY,
  company_id   INTEGER NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
  user_id      INTEGER UNIQUE REFERENCES users(id) ON DELETE SET NULL,
  badge_number TEXT NOT NULL UNIQUE,
  first_name   TEXT NOT NULL,
  last_name    TEXT NOT NULL,
  email        TEXT NOT NULL,
  phone        TEXT,
  type         TEXT NOT NULL CHECK (type IN ('permanent', 'temporary')),
  valid_from   TEXT NOT NULL,          -- datum JJJJ-MM-DD
  valid_until  TEXT,                   -- datum JJJJ-MM-DD, verplicht bij tijdelijk
  blocked      INTEGER NOT NULL DEFAULT 0 CHECK (blocked IN (0, 1)),
  created_by   INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  CHECK (type = 'permanent' OR valid_until IS NOT NULL),
  CHECK (valid_until IS NULL OR valid_until >= valid_from)
);
CREATE INDEX IF NOT EXISTS idx_owners_company ON badge_owners(company_id);
CREATE INDEX IF NOT EXISTS idx_owners_name ON badge_owners(last_name, first_name);

-- Tot welke serverruimtes heeft een badgeowner toegang?
CREATE TABLE IF NOT EXISTS badge_access (
  badge_owner_id INTEGER NOT NULL REFERENCES badge_owners(id) ON DELETE CASCADE,
  server_room_id INTEGER NOT NULL REFERENCES server_rooms(id) ON DELETE CASCADE,
  PRIMARY KEY (badge_owner_id, server_room_id)
);
CREATE INDEX IF NOT EXISTS idx_access_room ON badge_access(server_room_id);

-- Een scanner hangt aan de deur van één serverruimte.
-- We bewaren enkel een hash van de API-key, nooit de key zelf.
CREATE TABLE IF NOT EXISTS scanners (
  id             INTEGER PRIMARY KEY,
  server_room_id INTEGER NOT NULL REFERENCES server_rooms(id) ON DELETE CASCADE,
  name           TEXT NOT NULL,
  api_key_hash   TEXT NOT NULL UNIQUE
);

-- Elke scan wordt bewaard: Security kan zien wie waar binnen wou.
CREATE TABLE IF NOT EXISTS access_logs (
  id             INTEGER PRIMARY KEY,
  scanner_id     INTEGER REFERENCES scanners(id) ON DELETE SET NULL,
  server_room_id INTEGER REFERENCES server_rooms(id) ON DELETE SET NULL,
  badge_owner_id INTEGER REFERENCES badge_owners(id) ON DELETE SET NULL,
  badge_number   TEXT NOT NULL,
  granted        INTEGER NOT NULL CHECK (granted IN (0, 1)),
  reason         TEXT NOT NULL,
  scanned_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_logs_time ON access_logs(scanned_at);
CREATE INDEX IF NOT EXISTS idx_logs_owner ON access_logs(badge_owner_id);
