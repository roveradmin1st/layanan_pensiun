#!/usr/bin/env bash
# ==============================================================================
# Interactive Encrypted Database Unlock & First-Release Launch (DRP Tool)
# Executed directly by the owner in an interactive SSH terminal (`ssh -t`) so the
# GPG passphrase NEVER enters chat, logs, CLI arguments, or environment variables.
#
# Usage:
#   sudo /usr/local/lib/layanan-pensiunan/ops/unlock_and_launch.sh \
#     --gpg /path/to/backup.sqlite.gpg \
#     --archive /path/to/release-<sha>.tar.gz \
#     --commit <40-char-sha> \
#     [--expected-sha256 <64-char-hex>]
# ==============================================================================
set -euo pipefail
umask 077

if [[ "${EUID}" -ne 0 ]]; then
  echo "ERROR: Run with sudo." >&2
  exit 1
fi

GPG_FILE=""
RELEASE_ARCHIVE=""
TARGET_COMMIT=""
EXPECTED_GPG_SHA=""
LIVE_DB="/srv/layanan-pensiunan/shared/data/enterprise.sqlite"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --gpg) GPG_FILE="$2"; shift 2 ;;
    --archive) RELEASE_ARCHIVE="$2"; shift 2 ;;
    --commit) TARGET_COMMIT="$2"; shift 2 ;;
    --expected-sha256) EXPECTED_GPG_SHA="$2"; shift 2 ;;
    *) echo "ERROR: Unknown argument: $1" >&2; exit 2 ;;
  esac
done

if [[ -z "${GPG_FILE}" || -z "${RELEASE_ARCHIVE}" || -z "${TARGET_COMMIT}" ]]; then
  echo "Usage: $0 --gpg <file.sqlite.gpg> --archive <release.tar.gz> --commit <40-hex-sha> [--expected-sha256 <sha256>]" >&2
  exit 2
fi

if [[ ! "${TARGET_COMMIT}" =~ ^[0-9a-f]{40}$ ]]; then
  echo "ERROR: --commit must be a 40-character lowercase hex SHA." >&2
  exit 2
fi

if [[ -f "${LIVE_DB}" ]]; then
  echo "ERROR: Production database already exists at ${LIVE_DB}. Aborting to protect live data." >&2
  exit 1
fi

if [[ ! -f "${GPG_FILE}" || -L "${GPG_FILE}" ]]; then
  echo "ERROR: Missing or symlinked encrypted backup file at ${GPG_FILE}" >&2
  exit 1
fi

if [[ ! -f "${RELEASE_ARCHIVE}" || -L "${RELEASE_ARCHIVE}" ]]; then
  echo "ERROR: Missing or symlinked release archive at ${RELEASE_ARCHIVE}" >&2
  exit 1
fi

if [[ -n "${EXPECTED_GPG_SHA}" ]]; then
  ACTUAL_SHA="$(sha256sum "${GPG_FILE}" | cut -d' ' -f1)"
  if [[ "${ACTUAL_SHA}" != "${EXPECTED_GPG_SHA,,}" ]]; then
    echo "ERROR: Encrypted backup SHA-256 mismatch (${ACTUAL_SHA} != ${EXPECTED_GPG_SHA,,})" >&2
    exit 1
  fi
fi

WORK_DIR="$(mktemp -d /srv/layanan-pensiunan/backup-staging/unlock-XXXXXX)"
KEYHOME="${WORK_DIR}/gnupg"
DECRYPTED="${WORK_DIR}/restored.sqlite"
mkdir -p -m 0700 "${KEYHOME}"

cleanup() {
  gpgconf --homedir "${KEYHOME}" --kill all >/dev/null 2>&1 || true
  rm -rf "${WORK_DIR}"
}
trap cleanup EXIT

echo ""
echo "========================================================================"
echo " DEKRIPSI DATABASE PRODUKSI — KETIKAN PASSPHRASE TERSEMBUNYI"
echo "========================================================================"
/usr/bin/gpg --homedir "${KEYHOME}" --no-symkey-cache --pinentry-mode loopback --decrypt --output "${DECRYPTED}" "${GPG_FILE}"
chmod 0600 "${DECRYPTED}"

echo "[1/4] Memverifikasi integritas SQLite & kontrak data lp-production-20261109-v1..."
/usr/bin/python3 -I - "${DECRYPTED}" <<'PY'
from contextlib import closing
import json, sqlite3, sys

db_path = sys.argv[1]
with closing(sqlite3.connect(f"file:{db_path}?mode=ro", uri=True, timeout=30)) as db:
    chk = db.execute("PRAGMA integrity_check").fetchall()
    if chk != [("ok",)]:
        raise SystemExit(f"FATAL: SQLite integrity_check failed: {chk}")
    row = db.execute("SELECT payload FROM kv_store WHERE collection='enterprise_state'").fetchone()
    if not row or not row[0]:
        raise SystemExit("FATAL: Missing enterprise_state payload")
    state = json.loads(row[0])
    fmt = state.get("meta", {}).get("production_format")
    if fmt != "lp-production-20261109-v1":
        raise SystemExit(f"FATAL: Unexpected production_format: {fmt}")
    counts = {k: len(state.get(k, [])) for k in ("users", "leads", "lead_requests", "applications", "simulations", "claims")}
    files = db.execute("SELECT COUNT(*) FROM uploaded_files").fetchone()[0]
    print("INTEGRITY OK:", json.dumps({"production_format": fmt, "counts": counts, "files": files}))
PY

echo "[2/4] Memasang database ke /srv/layanan-pensiunan/shared/data/enterprise.sqlite (lpapp:lpapp, 0600)..."
chown lpapp:lpapp "${DECRYPTED}"
chmod 0600 "${DECRYPTED}"
mv "${DECRYPTED}" "${LIVE_DB}"
sync

echo "[3/4] Mengaktifkan rilis produksi ${TARGET_COMMIT} (1 fork lpapp di 127.0.0.1:4000)..."
/usr/bin/python3 -I /usr/local/lib/layanan-pensiunan/ops/bootstrap_first_release.py \
  --archive "${RELEASE_ARCHIVE}" \
  --commit "${TARGET_COMMIT}"

chmod 0750 /var/lib/layanan-pensiunan/.pm2
chmod 0600 /var/lib/layanan-pensiunan/.pm2/dump.pm2* 2>/dev/null || true

echo "[4/4] Menjalankan pemeriksaan menyeluruh lp-release status & server_doctor.py..."
/usr/local/bin/lp-release status
/usr/bin/python3 -I /usr/local/lib/layanan-pensiunan/ops/server_doctor.py
echo "=== UNLOCK_AND_LAUNCH_SUCCESS ==="
