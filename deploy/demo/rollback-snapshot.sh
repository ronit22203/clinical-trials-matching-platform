#!/usr/bin/env bash
# Replace the live demo volumes with a snapshot directory.
# Usage: bash deploy/demo/rollback-snapshot.sh data/demo-snapshots/<stamp>
set -euo pipefail

if [[ $# -ne 1 ]]; then
  printf 'usage: %s data/demo-snapshots/<stamp>\n' "$0" >&2
  exit 1
fi

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"

snap="$1"
[[ -d "$snap/qdrant" && -d "$snap/neo4j" && -d "$snap/models" ]] || {
  printf 'rollback: %s is missing qdrant, neo4j, or models\n' "$snap" >&2
  exit 1
}

previous="data/demo-snapshots/pre-rollback-$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "$previous"

compose=(docker compose --env-file .env -f docker-compose.demo.yml)
if [[ -f .env ]]; then
  "${compose[@]}" stop reasoning qdrant neo4j
else
  printf 'rollback: no .env yet. Swapping directories without stopping containers.\n'
fi

move_aside() {
  local name="$1"
  if [[ -d "data/$name" ]]; then
    mv "data/$name" "$previous/$name"
  fi
  mkdir -p "data/$name"
  cp -a "$snap/$name/." "data/$name/"
}

move_aside qdrant
move_aside neo4j
move_aside models
if [[ -d "$snap/artifacts" ]]; then
  move_aside artifacts
fi
if [[ -d "$snap/pdfs" ]]; then
  move_aside pdfs
fi

printf 'Previous live data is in %s\n' "$previous"
if [[ -f .env ]]; then
  "${compose[@]}" up -d reasoning qdrant neo4j
fi
