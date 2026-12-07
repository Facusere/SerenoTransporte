#!/usr/bin/env bash
set -euo pipefail

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "Falta DATABASE_URL (ej. postgres://postgres:postgres@localhost:5432/sereno_test)"
  exit 1
fi

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "$DIR/schema.sql"
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "$DIR/seed.sql"
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "$DIR/test/rls_test.sql"
