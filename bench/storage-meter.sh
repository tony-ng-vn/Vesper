#!/usr/bin/env bash
# One isolated profile per cluster. No edits, saves or cache writes in the checkout.
set -euo pipefail
umask 077
if (( $# < 1 || $# > 2 )); then
  echo "Usage: bash bench/storage-meter.sh NEW_RESULTS_DIR [all|smoke|fresh|inline|shared|shared-wake|quiet|direct|wake|walk]" >&2
  exit 2
fi
tools=$(cd "$(dirname "$0")" && pwd -P)
root=$(cd "${SOURCE_DIR:-$tools/..}" && pwd -P)
mode=${2:-all}
case "$mode" in
  all|smoke|fresh|inline|shared|shared-wake|quiet|direct|wake|walk) ;;
  *) echo "Unknown benchmark" >&2; exit 2 ;;
esac
[[ -f "$root/server/index.js" && -f "$root/package.json" && -d "$root/public/materials/bounce" ]] || {
  echo 'Use a complete Vesper checkout including public/materials.' >&2
  exit 2
}
[[ -d "$root/node_modules/pg" && -d "$root/node_modules/socket.io-client" ]] || {
  echo 'Install the locked dependencies in the checkout first.' >&2
  exit 2
}
unset DATABASE_URL TEST_DATABASE_URL VESPER_SAVE VESPER_SAVE_KEY VERCEL STORAGE_SQLITE STORAGE_NO_PROBE
unset PGDATA PGHOST PGPORT PGUSER PGDATABASE PGPASSWORD PGSERVICE PGSERVICEFILE PGSSLMODE PGOPTIONS
unset VESPER_PG_WAKE STORAGE_PROFILE STORAGE_PG_WORKERS STORAGE_METER PYTHONOPTIMIZE
PG_BINDIR=${PG_BINDIR:-$(pg_config --bindir 2>/dev/null || true)}
[[ -x "$PG_BINDIR/initdb" && -x "$PG_BINDIR/pg_ctl" && -x "$PG_BINDIR/postgres" ]] || {
  echo 'Set PG_BINDIR to your local PostgreSQL bin directory.' >&2
  exit 2
}
PG_BINDIR=$(cd "$PG_BINDIR" && pwd -P)
TMPDIR=$(cd "${TMPDIR:-/tmp}" && pwd -P)
export PG_BINDIR TMPDIR
# pg_ctl passes the private socket directory to postgres as a startup option.
[[ "$TMPDIR" =~ ^/[a-zA-Z0-9_./-]+$ && ${#TMPDIR} -le 68 ]] || {
  echo 'Use a short temporary path without spaces, for example TMPDIR=/tmp.' >&2
  exit 2
}
[[ ! -e "$1" && ! -L "$1" ]] || { echo 'Choose an unused result path.' >&2; exit 2; }
parent=$(cd -- "$(dirname -- "$1")" && pwd -P)
public=$(cd "$root/public" && pwd -P)
for directory in "$parent" "$TMPDIR"; do
  if [[ "$directory" = "$public" || "$directory" = "$public/"* ]]; then
    echo 'Keep benchmark receipts and temporary files outside the public site.' >&2
    exit 2
  fi
done
mkdir -- "$1"
output=$(cd -- "$1" && pwd -P)
stage=$(mktemp -d "$TMPDIR/vesper-meter.XXXXXXXX")
cleanup() {
  if [[ -d "$stage" && "$stage" == */vesper-meter.???????? ]]; then
    rm -r -- "$stage"
  fi
}
trap cleanup EXIT
cd "$stage"
mkdir bench tests public server scripts
cp "$root/package.json" .
# Ignore generated preview credentials, local databases and unrelated files.
for module in "$root/server/"*.js; do
  if [[ "${module##*/}" != preview.js ]]; then cp "$module" server/; fi
done
cp "$root/scripts/"*.js scripts/
cp -RH "$root/public/"*.js "$root/public/materials" public/
cp "$tools/"{local,season-party,storage-local,storage-pg,storage-prior,storage-returns,storage-floor,storage-leases,storage-whispers}.mjs bench/
cp "$tools/../tests/storage-check.sh" tests/
ln -s "$root/node_modules" node_modules
git -C "$root" rev-parse --verify HEAD >"$output/revision.txt" 2>/dev/null || echo unversioned >"$output/revision.txt"
find server scripts public -type f -name '*.js' -print0 | LC_ALL=C sort -z | xargs -0 sha256sum >"$output/source-files.sha256"
sha256sum bench/*.mjs tests/storage-check.sh >"$output/fixture-files.sha256"
node --version >"$output/node-version.txt"
"$PG_BINDIR/postgres" --version >"$output/postgres-version.txt"
export SOURCE_DIR="$stage"
node --input-type=module -e "import { graphics } from './server/graphics.js'; graphics(process.cwd())" 2>"$output/graphics.log"
if grep -q 'Using original asset' "$output/graphics.log"; then
  echo "Could not prepare graphics. See $output/graphics.log." >&2
  exit 1
fi
profile_vesper_house() {
  local key=$1
  export RESULTS="$output/$key"
  mkdir "$RESULTS"
  echo "Running $key"
  date -u +%FT%TZ >"$RESULTS/start.txt"
  if ! bash tests/storage-check.sh meter "$key" >"$RESULTS/events.log" 2>&1; then
    echo "Failed. See $RESULTS/events.log." >&2
    return 1
  fi
  date -u +%FT%TZ >"$RESULTS/finish.txt"
  python3 "$tools/storage-summary.py" "$RESULTS" >"$RESULTS/summary.json"
  cat "$RESULTS/summary.json"
}
if [[ "$mode" == all ]]; then
  for key in fresh inline shared quiet direct wake walk; do profile_vesper_house "$key"; done
else
  profile_vesper_house "$mode"
fi
echo "Saved $output"
