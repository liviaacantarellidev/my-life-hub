BEGIN;

CREATE SCHEMA IF NOT EXISTS life_hub;
REVOKE ALL ON SCHEMA life_hub FROM PUBLIC;

CREATE TABLE IF NOT EXISTS life_hub.hub_accounts (
  id text PRIMARY KEY,
  email text NOT NULL UNIQUE,
  salt text NOT NULL,
  hash text NOT NULL
);
ALTER TABLE life_hub.hub_accounts ADD COLUMN IF NOT EXISTS profile jsonb;

CREATE TABLE IF NOT EXISTS life_hub.hub_sessions (
  token text PRIMARY KEY,
  account_id text NOT NULL REFERENCES life_hub.hub_accounts(id) ON DELETE CASCADE,
  expires bigint NOT NULL
);
CREATE INDEX IF NOT EXISTS hub_sessions_expires_idx ON life_hub.hub_sessions (expires);

CREATE TABLE IF NOT EXISTS life_hub.hub_data (
  account_id text PRIMARY KEY REFERENCES life_hub.hub_accounts(id) ON DELETE CASCADE,
  snapshot jsonb NOT NULL
);

CREATE TABLE IF NOT EXISTS life_hub.hub_auth_attempts (
  address text PRIMARY KEY,
  hits integer NOT NULL,
  expires bigint NOT NULL
);
CREATE INDEX IF NOT EXISTS hub_auth_attempts_expires_idx ON life_hub.hub_auth_attempts (expires);

COMMIT;
