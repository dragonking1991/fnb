#!/bin/sh
# Creates the least-privilege database roles used by the platform.
#   fnb_owner    – owns schema objects; used ONLY by the migration job.
#   fnb_app      – API runtime role: NOSUPERUSER, NOBYPASSRLS, owns nothing,
#                  every query is filtered by Row-Level Security.
#   fnb_platform – provisioning/back-office jobs (create tenants, seed);
#                  never used by the request path.
#   fnb_lookup   – NOLOGIN owner of the narrow SECURITY DEFINER lookups
#                  (resolve tenant code, QR token, webhook endpoint).
# In production create these with your IaC/secrets manager instead.
set -eu

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres \
  -v owner_pw="$FNB_OWNER_PASSWORD" \
  -v app_pw="$FNB_APP_PASSWORD" \
  -v platform_pw="$FNB_PLATFORM_PASSWORD" <<'SQL'
CREATE ROLE fnb_owner LOGIN CREATEDB NOSUPERUSER NOBYPASSRLS NOCREATEROLE PASSWORD :'owner_pw';
CREATE ROLE fnb_app LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE PASSWORD :'app_pw';
CREATE ROLE fnb_platform LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE PASSWORD :'platform_pw';
CREATE ROLE fnb_lookup NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
-- fnb_owner must be a member of fnb_lookup to hand function ownership to it.
GRANT fnb_lookup TO fnb_owner;

-- Defence in depth against slow-query DoS and stuck transactions.
ALTER ROLE fnb_app SET statement_timeout = '5s';
ALTER ROLE fnb_app SET lock_timeout = '3s';
ALTER ROLE fnb_app SET idle_in_transaction_session_timeout = '15s';

CREATE DATABASE fnb OWNER fnb_owner;
SQL
