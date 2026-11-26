#!/usr/bin/env bash
# Package a restorable demo corpus: Qdrant storage, Neo4j data, BGE cache.
# Stop Qdrant and Neo4j first so the copy is consistent.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"

fail() {
  printf 'snapshot: %s\n' "$1" >&2
  exit 1
}

running="$(docker compose -f docker-compose.local.yml ps --status running --format '{{.Service}}' 2>/dev/null || true)"
if printf '%s\n' "$running" | grep -qx 'qdrant'; then
  fail "Qdrant is running. Stop it first: docker compose -f docker-compose.local.yml stop qdrant"
fi
if printf '%s\n' "$running" | grep -qx 'neo4j'; then
  fail "Neo4j is running. Stop it first: docker compose -f docker-compose.local.yml stop neo4j"
fi

if [[ ! -d data/qdrant/collections ]] || [[ -z "$(find data/qdrant/collections -mindepth 1 -print -quit 2>/dev/null)" ]]; then
  fail "data/qdrant has no collections. Ingest the demo corpus before snapshotting."
fi
if [[ ! -d data/neo4j/databases ]]; then
  fail "data/neo4j has no databases. Start Neo4j once, ingest, then stop it and snapshot."
fi

require_model() {
  local folder="$1"
  local min_kb="$2"
  if ! find data/models -type d -name "$folder" -print -quit | grep -q .; then
    fail "Missing ${folder} under data/models. Run: make reasoning-download-models"
  fi
  local largest
  largest="$(find "data/models/${folder}" -type f -exec du -k {} + | sort -n | tail -1 | awk '{print $1}')"
  if [[ -z "${largest}" || "${largest}" -lt "${min_kb}" ]]; then
    fail "${folder} has no weight file of at least ${min_kb} KB (largest is ${largest:-0} KB). Run: make reasoning-download-models"
  fi
}
require_model "models--BAAI--bge-small-en-v1.5" 80000
require_model "models--BAAI--bge-reranker-base" 200000

stamp="$(date -u +%Y%m%dT%H%M%SZ)"
dest="data/demo-snapshots/${stamp}"
mkdir -p "$dest"
cp -a data/qdrant "$dest/qdrant"
cp -a data/neo4j "$dest/neo4j"
cp -a data/models "$dest/models"

if [[ -d data/artifacts ]] && [[ -n "$(find data/artifacts -type f -print -quit 2>/dev/null)" ]]; then
  cp -a data/artifacts "$dest/artifacts"
else
  printf 'snapshot: no data/artifacts files. Citation snippets will 404 until you add them.\n'
fi
if [[ -d data/pdfs ]] && [[ -n "$(find data/pdfs -type f -name '*.pdf' -print -quit 2>/dev/null)" ]]; then
  cp -a data/pdfs "$dest/pdfs"
fi

{
  printf 'stamp=%s\n' "$stamp"
  printf 'qdrant_collections=%s\n' "$(find "$dest/qdrant/collections" -mindepth 1 -maxdepth 1 -type d | wc -l | tr -d ' ')"
  printf 'neo4j_password_note=NEO4J_PASSWORD on the VPS must match the password already stored in this Neo4j data directory.\n'
} > "$dest/MANIFEST.txt"

tar -C data/demo-snapshots -czf "data/demo-snapshots/${stamp}.tar.gz" "$stamp"
printf 'Wrote %s\n' "data/demo-snapshots/${stamp}.tar.gz"
printf 'On the VPS, after copying the tarball to /opt/demo:\n'
printf '  tar -C /opt/demo/data/demo-snapshots -xzf /opt/demo/data/demo-snapshots/%s.tar.gz\n' "$stamp"
printf '  bash deploy/demo/rollback-snapshot.sh data/demo-snapshots/%s\n' "$stamp"
