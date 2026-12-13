#!/usr/bin/env bash
# Fresh temporary cluster for local storage measurements and integration tests.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
bin=${PG_BINDIR:-$(pg_config --bindir 2>/dev/null || true)}
if [[ ! -x "$bin/initdb" || ! -x "$bin/pg_ctl" ]]; then
  echo 'Set PG_BINDIR to the PostgreSQL bin directory.' >&2
  exit 1
fi
mode=${1:-checks}
case "$mode" in
  rooms|soak|hosted|checks|twelve|profile|meter) ;;
  *) echo 'Choose rooms, hosted, soak, twelve, profile, meter or checks.' >&2; exit 1 ;;
esac
if (( $# )); then shift; fi
unset DATABASE_URL TEST_DATABASE_URL PGHOST PGPORT PGUSER PGDATABASE PGDATA PGPASSWORD PGSERVICE PGSERVICEFILE STORAGE_SQLITE
base=$(mktemp -d "${TMPDIR:-/tmp}/vesper-pg.XXXXXXXX")
cleanup() {
  if "$bin/pg_ctl" -D "$base/db" status >/dev/null 2>&1; then
    "$bin/pg_ctl" -D "$base/db" -m fast -w stop >&2 || return 1
  fi
  # Only the private directory allocated by this invocation.
  if [[ "$base" == */vesper-pg.???????? ]]; then rm -r -- "$base"; fi
}
trap cleanup EXIT
mkdir "$base/temp"
"$bin/initdb" --username=bench --encoding=UTF8 --locale=C -D "$base/db" --auth-local=trust --auth-host=reject >/dev/null
options="-h '' -k $base -p 3181"
if [[ "$mode" == meter ]]; then
  options+=" -c min_wal_size=32MB -c max_wal_size=128MB"
fi
"$bin/pg_ctl" -D "$base/db" -l "$base/log" -o "$options" -w start >&2
export TMPDIR="$base/temp" VESPER_SAVE="$base/temp/save.sqlite" VESPER_PREVIEW=0
export TEST_DATABASE_URL="postgresql://bench@localhost:3181/postgres?host=$base"
if [[ "$mode" == checks ]]; then
  VESPER_LOCK_ORDER=1 VESPER_LIFE_LEASE=1 VESPER_JOURNAL_TEST=1 node --test --test-concurrency=1 \
    tests/storage.test.js tests/journals.test.js tests/continuity-sqlite.test.js \
    tests/continuity-sockets.test.js tests/life-server.test.js tests/durability.test.js \
    tests/continuity-archive.test.js
elif [[ "$mode" == hosted ]]; then
  node tests/hosted-sockets.js "$@"
elif [[ "$mode" == twelve ]]; then
  VESPER_TWELVE_PG=1 node --test tests/twelve-workers.test.js
elif [[ "$mode" == meter ]]; then
  unset STORAGE_NO_PROBE IDLE
  export STORAGE_PROFILE=1 STORAGE_PG_WORKERS=2 REPEAT=1 STRICT=1 STORAGE_METER=1
  export GUESTS=100 SEASONS=8 PACK=0 WARM=0 VESPER_PG_WAKE=0
  export STORAGE_VISIT=${1:-smoke}
  TICKS=$(getconf CLK_TCK)
  export TICKS
  case "$STORAGE_VISIT" in
    smoke) GUESTS=12 SEASONS=1 WARM=1 PACK=1 node bench/season-party.mjs ;;
    fresh) node bench/season-party.mjs ;;
    inline) WARM=1 node bench/season-party.mjs ;;
    shared) WARM=1 PACK=1 node bench/season-party.mjs ;;
    shared-wake) WARM=1 PACK=1 VESPER_PG_WAKE=1 node bench/season-party.mjs ;;
    quiet) IDLE=1 BURST=10 GAP=320 RESIDENCE=11000 node bench/storage-leases.mjs ;;
    direct) IDLE=1 ATTEMPTS=64 node bench/storage-whispers.mjs ;;
    wake) IDLE=1 ATTEMPTS=64 VESPER_PG_WAKE=1 node bench/storage-whispers.mjs ;;
    walk) IDLE=1 STEPS=24 node bench/storage-floor.mjs ;;
    *) echo 'Unknown storage visit.' >&2; exit 2 ;;
  esac
elif [[ "$mode" == profile ]]; then
  STORAGE_PROFILE=1 STORAGE_PG_WORKERS=2 REPEAT=1 node bench/season-party.mjs
else
  node "tests/storage-$mode.js" "$@"
fi
