#!/usr/bin/env bash
set -euo pipefail

# AVIO CLOUD — Isolated Staging PostgreSQL Replay & Verification Runner
# Usage:
#   STAGING_DATABASE_URL="postgresql://..." ./supabase/staging-package/replay-staging.sh --fresh
#   STAGING_DATABASE_URL="postgresql://..." ./supabase/staging-package/replay-staging.sh --upgrade
#
# Safety:
# - Never targets production. Requires explicit STAGING_DATABASE_URL.
# - Runs with ON_ERROR_STOP=1 so any SQL error aborts immediately.

MODE="${1:---fresh}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
MIGRATIONS_DIR="$(cd "${SCRIPT_DIR}/../migrations" && pwd)"

if [[ -z "${STAGING_DATABASE_URL:-}" ]]; then
  echo "ERROR: STAGING_DATABASE_URL must be set to an isolated staging or local disposable PostgreSQL URI." >&2
  exit 1
fi

if ! command -v psql >/dev/null 2>&1; then
  echo "ERROR: psql is not installed in this environment." >&2
  exit 1
fi

run_sql() {
  local file="$1"
  echo "==> Executing: ${file}"
  psql "${STAGING_DATABASE_URL}" -v ON_ERROR_STOP=1 -f "${file}"
}

if [[ "${MODE}" == "--fresh" ]]; then
  for num in 0001 0002 0003 0004 0005 0006 0007 0008 0009 0010 0011 0012 0013; do
    match=("${MIGRATIONS_DIR}/${num}_"*.sql)
    if [[ ! -f "${match[0]}" ]]; then
      echo "ERROR: Missing migration ${num} in ${MIGRATIONS_DIR}" >&2
      exit 1
    fi
    run_sql "${match[0]}"
  done
  echo "==> Re-running 0013 to verify migration idempotency..."
  run_sql "${MIGRATIONS_DIR}/0013_phase_3_6_vat_and_financial_integrity.sql"
elif [[ "${MODE}" == "--upgrade" ]]; then
  run_sql "${MIGRATIONS_DIR}/0013_phase_3_6_vat_and_financial_integrity.sql"
  echo "==> Re-running 0013 to verify migration idempotency..."
  run_sql "${MIGRATIONS_DIR}/0013_phase_3_6_vat_and_financial_integrity.sql"
else
  echo "ERROR: Unknown mode '${MODE}'. Use --fresh or --upgrade." >&2
  exit 1
fi

run_sql "${SCRIPT_DIR}/01_verify_readonly_schema_and_data.sql"
run_sql "${SCRIPT_DIR}/02_verify_function_signatures.sql"
run_sql "${SCRIPT_DIR}/03_verify_rls_and_privileges.sql"
run_sql "${SCRIPT_DIR}/04_verify_financial_integration_rollback_test.sql"

echo "ALL STAGING MIGRATION AND VERIFICATION CHECKS COMPLETED SUCCESSFULLY."
