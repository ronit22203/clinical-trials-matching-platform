# UI Integration

The current interface is `palantir-blueprint`, a Vite + React app. Types and fetch wrappers live in `palantir-blueprint/src/lib/api.ts`. The browser calls same-origin `/api/...`. Vite sends `/api/ingest*` to `:8002` and every other `/api*` route to `:8000`. Proxy order in `palantir-blueprint/vite.config.ts` matters: the ingest rule is registered first.

There is no `VITE_API_BASE_URL` and no Next.js `NEXT_PUBLIC_*` client. `API_BASE` in `api.ts` is an empty string.

## Login

`LoginPage` posts `username` and `password` to `POST /api/auth/login`. The access token is stored in `sessionStorage` and in an `auth_token` cookie. Later requests send `Authorization: Bearer` and `X-Auth-Token`. A `401` clears the token and dispatches `auth:logout`.

## Query pane

`QueryPane` does not poll a job id.

1. `matchQuery()` posts multipart form data to `POST /api/match` with `query`, `target`, optional `source` and `source_slug`, and `top_k`.
2. The response is `BackendMatchResponse`: `found`, `matches`, `graphFacts`, `retrievalContext`, `empty`, `evidenceId`, `latency_ms`.
3. When `found` is true, `fetchSynthesisStream()` posts `{ query, evidenceId }` to `POST /api/synthesis/stream` and reads SSE events: `meta`, `token`, `done`, `error`.

`target` is `literature` or `patient_context`. Patient context sends the active upload filename and slug. Literature omits both. The two targets are not merged.

A match chunk (`BackendMatch`) carries `chunkIndex`, `score`, `source`, `content`, `context`, `pageNumber`, `charStart`, `charEnd`, and `evidence` triplets. The graph panel reads `GET /api/debug/subgraph/{entity}` into `nodes` and `links`.

## Ingestion pane

`IngestionPane` uploads a PDF to `POST /api/ingest` and reads the SSE stream on that same response. It does not open a second `/ingest/stream/:jobId` URL.

Artifact previews:

| UI need | Route |
|---------|-------|
| Chunk cards | `GET /api/ingest/artifacts/chunks/{slug}` |
| Cleaned or converted text | `GET /api/ingest/artifacts/clean/{slug}` or `.../markdown/{slug}` |
| OCR debug image | `GET /api/ingest/artifacts/ocr-viz/{slug}/{page}` |
| Graph for the upload | `GET /api/ingest/artifacts/kg-graph/{slug}` |
| Pipeline inventory | `GET /api/ingest/status` |

Chunk objects use `content`, `context`, `level`, `page_number`, `is_boilerplate`, `char_start`, and `char_end`.

## Hosted demo

The demo UI is this same app behind Caddy. Synthesis still uses `/api/match` then `/api/synthesis/stream`. Ingestion is not served on the demo host. The reasoning server rejects `target=patient_context` when `DEMO_RETRIEVAL_TARGETS` is literature-only.
