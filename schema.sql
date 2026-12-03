CREATE TABLE IF NOT EXISTS cases (
  id         SERIAL PRIMARY KEY,
  case_no    TEXT GENERATED ALWAYS AS ('C-' || LPAD(id::text, 3, '0')) STORED,
  ao_name    TEXT NOT NULL,
  employer   TEXT NOT NULL,
  violation  TEXT NOT NULL,
  priority   BOOLEAN NOT NULL DEFAULT FALSE,      -- with complainant
  er_type    TEXT NOT NULL,                       -- Single Proprietor, Corporation, ...
  stage      TEXT NOT NULL DEFAULT 'check'
             CHECK (stage IN ('check','transmit','receive','review','dlprep','lawyer','service','emr','done','returned','remanded')),
  dl_record  BOOLEAN NOT NULL DEFAULT FALSE,      -- DL Records (B)
  emr_list   BOOLEAN NOT NULL DEFAULT FALSE,      -- EMR List (C)
  checked    INT[] NOT NULL DEFAULT '{}',         -- ticked checklist items
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS case_log (
  id        SERIAL PRIMARY KEY,
  case_id   INT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  note      TEXT NOT NULL,
  logged_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS users (
  id        SERIAL PRIMARY KEY,
  username  TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  role      TEXT NOT NULL CHECK (role IN ('AO','Clerk','EDMD','Lawyer')),
  salt      TEXT NOT NULL,
  pw_hash   TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS documents (
  id          SERIAL PRIMARY KEY,
  case_id     INT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  requirement TEXT NOT NULL,
  filename    TEXT NOT NULL,
  mime        TEXT NOT NULL,
  size        INT NOT NULL,
  uploaded_by TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  data        BYTEA NOT NULL
);

CREATE TABLE IF NOT EXISTS deleted_cases (
  id         SERIAL PRIMARY KEY,
  case_no    TEXT,
  employer   TEXT,
  deleted_by TEXT,
  deleted_at TIMESTAMPTZ NOT NULL DEFAULT now()
);