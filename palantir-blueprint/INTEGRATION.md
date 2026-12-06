# UI integration

The live contracts are in [docs_v2/reference/ui-integration.md](../docs_v2/reference/ui-integration.md). Request shapes are in [docs_v2/reference/api-reference.md](../docs_v2/reference/api-reference.md).

The client is `src/lib/api.ts`. The query pane calls `POST /api/match`, then `POST /api/synthesis/stream`. Ingestion uploads to `POST /api/ingest` and reads server-sent events from that response.
