# Backend Endpoints

Request and response fields for the routes the UI calls are in [API Reference](api-reference.md). This page is the short map.

Reasoning listens on `:8000`. Ingestion listens on `:8002`. Both require the JWT from `POST /api/auth/login` except `GET /api/live`, `GET /api/health`, `GET /metrics`, and login itself.

## Reasoning

| Method | Path | Phase |
|--------|------|-------|
| `GET` | `/api/live` | Process up |
| `GET` | `/api/health` | Synthesis provider probe |
| `POST` | `/api/auth/login` | Issue a bearer token |
| `POST` | `/api/match` | Retrieve passages and graph facts. Returns `evidenceId` when `found` is true |
| `POST` | `/api/synthesis` | Write an answer from cached or freshly retrieved evidence |
| `POST` | `/api/synthesis/stream` | Same write, as SSE, and only from a cached `evidenceId` |
| `GET` | `/api/verify` | Byte-range snippet of a cleaned artifact |
| `GET` | `/api/pdf/{path}` | PDF for the viewer |
| `GET` | `/api/sources/{slug}/ocr/{page}` | OCR page image |
| `GET` | `/api/debug/heatmap` | Sentence similarity heatmap |
| `GET` | `/api/debug/subgraph/{entity}` | One-hop graph neighbourhood |
| `GET` | `/api/stats` | Latest benchmark manifest |

`POST /api/query` and the old `/api/query/{id}/results`, `/provenance`, `/knowledge-graph`, and `/retrieval-details` routes are not implemented.

## Ingestion

| Method | Path | What it returns |
|--------|------|-----------------|
| `POST` | `/api/ingest` | SSE progress for one uploaded PDF |
| `GET` | `/api/ingest/status` | Artifact presence per slug |
| `GET` | `/api/ingest/artifacts/ocr-viz/{slug}/{page}` | Debug image |
| `GET` | `/api/ingest/artifacts/markdown/{slug}` | Converted markdown preview |
| `GET` | `/api/ingest/artifacts/clean/{slug}` | Cleaned markdown preview |
| `GET` | `/api/ingest/artifacts/chunks/{slug}` | Chunk array |
| `GET` | `/api/ingest/artifacts/kg-graph/{slug}` | Triplets for that document |
| `GET` | `/api/ingest/artifacts/pdf` | Uploaded PDF |

The browser client is `palantir-blueprint/src/lib/api.ts`. Component wiring is in [UI Integration](ui-integration.md).
