#!/usr/bin/env bash
# Build a preview database: Supabase shims, the real migrations, then synthetic data.
# Needs superuser access through the standard PG* environment variables.
#   PGHOST=/tmp PGPORT=54329 PGUSER=postgres scripts/preview/setup-db.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
DB="${PREVIEW_DB:-simrs}"
DAYS="${PREVIEW_DAYS:-30}"
export TZ=Asia/Jakarta

psql -q -v ON_ERROR_STOP=1 -d postgres -c "drop database if exists $DB" -c "create database $DB"
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f scripts/preview/prelude.sql
for file in supabase/migrations/*.sql; do psql -q -v ON_ERROR_STOP=1 -d "$DB" -f "$file" >/dev/null; done
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f scripts/preview/seed-preview.sql
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f scripts/preview/seed-preview-init.sql

for ((offset = DAYS; offset >= 1; offset--)); do
  day=$(date -d "-$offset days" +%F)
  dow=$(date -d "$day" +%u)
  if [ "$dow" -le 5 ]; then n=$((48 + RANDOM % 15)); elif [ "$dow" -eq 6 ]; then n=$((26 + RANDOM % 9)); else n=$((10 + RANDOM % 7)); fi
  psql -q -At -d "$DB" -c "select preview.seed_day('$day', $n)"
done
psql -q -At -d "$DB" -c "select preview.seed_day('$(date +%F)', 62, true)"
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f scripts/preview/seed-preview-final.sql
psql -d "$DB" -Atc "select 'kunjungan', count(*) from visits union all select 'pasien', count(*) from patients union all select 'pembayaran', count(*) from payments"
