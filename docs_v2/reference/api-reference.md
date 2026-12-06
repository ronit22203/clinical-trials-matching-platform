# API Reference

Two HTTP servers:

| Server | Start | Port |
|--------|-------|------|
| Reasoning | `make reasoning-serve` | 8000 |
| Ingestion | `make ingestion-api`, also started by `make dev` | 8002 |

`make serve` starts the reasoning CLI, not these servers. `make dev` starts Ollama if needed, reasoning on `:8000`, ingestion on `:8002`, and the Vite UI on `:5173`.

The UI calls both servers through the Vite proxy, so the browser uses the page origin. Protected routes expect `Authorization: Bearer <token>` or `X-Auth-Token`. Login is `POST /api/auth/login` with form fields `username` and `password`.

Errors from reasoning use a JSON `detail` object: `code`, `message`, `retryable`.

## Reasoning (`:8000`)

### `GET /api/live`

Process is up. Does not call the model.

```json
{ "status": "ok" }
```

### `GET /api/health`

Probes the primary and fallback synthesis providers. Does not load Qdrant or Neo4j.

`200` when a model is reachable (`status` is `ready` or `degraded`). `503` when configuration is invalid or no model answers (`status` is `unavailable`).

```json
{
  "status": "ready",
  "synthesis": {
    "primary": { "model": "ollama/medgemma:4b", "available": true, "detail": null },
    "fallback": { "model": "ollama/medgemma:4b", "available": true, "detail": null },
    "active_model": "ollama/medgemma:4b"
  }
}
```

### `POST /api/auth/login`

Form body: `username`, `password`. Returns `{ "access_token", "token_type": "bearer" }`.

`401` `invalid_credentials`. `503` `auth_not_configured` when `AUTH_USERNAME` or a bcrypt `AUTH_PASSWORD_HASH` is missing.

### `POST /api/match`

Phase 1. Multipart form:

| Field | Required | Default | Notes |
|-------|----------|---------|-------|
| `query` | yes | — | Natural language question |
| `target` | no | `literature` | `literature` or `patient_context` |
| `source` | with patient target | — | Active document filename |
| `source_slug` | no | — | Document slug paired with `source` |
| `top_k` | no | `10` | 1–50 |

Literature requests that include `source` or `source_slug` return `422` `invalid_retrieval_context`. Patient requests without `source` return `422` `source_required`. The hosted demo rejects `patient_context`.

```json
{
  "query": "What is the starting treatment?",
  "found": true,
  "matches": [],
  "graphFacts": [],
  "graphAnchor": null,
  "retrievalContext": { "name": "literature", "collection": "medical_papers", "scope": "literature", "source": null, "source_slug": null },
  "empty": null,
  "evidenceId": "opaque-id",
  "latency_ms": 120.5
}
```

`evidenceId` is set only when `found` is true. The server keeps the last 32 evidence results for synthesis. `503` `retrieval_unavailable` means Qdrant or Neo4j could not be used.

Each match includes `chunkIndex`, `score`, `source`, `content`, `context`, page and character offsets, and `evidence` triplets (`head`, `relation`, `tail`, `tier`, `source`, `byteStart`, `byteEnd`).

### `POST /api/synthesis`

Phase 2. JSON body:

```json
{ "query": "What is the starting treatment?", "evidenceId": "opaque-id" }
```

When `evidenceId` is omitted, the server retrieves literature evidence for `query` and then synthesises. A cached id must belong to the same query.

```json
{
  "synthesis": "Start with ... [chunk_id=3]",
  "model": "ollama/medgemma:4b",
  "fallbackUsed": false,
  "tokensUsed": null
}
```

`409` `evidence_mismatch` or `empty_evidence`. `422` `synthesis_input_too_large`. `503` `synthesis_unavailable`.

### `POST /api/synthesis/stream`

JSON body requires both `query` and `evidenceId`. Response is `text/event-stream`. Events:

```json
{ "type": "meta", "model": "ollama/medgemma:4b", "fallbackUsed": false }
{ "type": "token", "text": "Start" }
{ "type": "done" }
{ "type": "error", "code": "synthesis_unavailable", "message": "...", "retryable": true }
```

### Other reasoning routes

| Route | Auth | Purpose |
|-------|------|---------|
| `GET /api/verify?source=&byte_start=&byte_end=` | yes | Snippet from a cleaned artifact |
| `GET /api/stats` | yes | Latest file under `benchmarking/results/` |
| `GET /api/pdf/{path}` | yes | PDF bytes for the viewer |
| `GET /api/sources/{slug}/ocr/{page}` | yes | One OCR page image |
| `GET /api/debug/heatmap` | yes | Sentence-level cosine heatmap |
| `GET /api/debug/subgraph/{entity}` | yes | One-hop Neo4j neighbourhood |
| `GET /metrics` | no | Prometheus metrics |

`/api/query` is not a route.

## Ingestion (`:8002`)

`POST /api/ingest` accepts a PDF upload and streams server-sent events until `stage` is `done` or `error`. Each event has `stage`, `status`, and `message`. Stages are `ocr`, `convert`, `clean`, `chunk`, `vectorize`, `kg`, then `done`.

| Route | Purpose |
|-------|---------|
| `GET /api/ingest/status` | Which artifacts exist for each document slug |
| `GET /api/ingest/artifacts/ocr-viz/{slug}/{page}` | OCR debug image |
| `GET /api/ingest/artifacts/markdown/{slug}` | Converted markdown preview |
| `GET /api/ingest/artifacts/clean/{slug}` | Cleaned markdown preview |
| `GET /api/ingest/artifacts/chunks/{slug}` | Chunk JSON: `content`, `context`, `level`, `page_number`, `is_boilerplate`, `char_start`, `char_end` |
| `GET /api/ingest/artifacts/kg-graph/{slug}` | Triplets written for that document |
| `GET /api/ingest/artifacts/pdf` | Uploaded PDF |

The typed browser client is `palantir-blueprint/src/lib/api.ts`.

## curl

```bash
# Liveness, no token
curl -s http://localhost:8000/api/live

# Login, then retrieval. Quote the token.
TOKEN=$(curl -s -X POST http://localhost:8000/api/auth/login \
  -d "username=admin&password=admin" | jq -r .access_token)

curl -s -X POST http://localhost:8000/api/match \
  -H "Authorization: Bearer $TOKEN" \
  -F 'query=What is the starting treatment?' \
  -F 'target=literature'
```

Interactive schemas: `http://localhost:8000/docs` and `http://localhost:8002/docs`.
