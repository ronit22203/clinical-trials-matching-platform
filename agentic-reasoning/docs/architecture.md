# Reasoning architecture

Policy is `config/app.yaml`. Python executes it. The model does not decide which tools to call.

## Principles

**Retrieval is mandatory.** Every query searches Qdrant and Neo4j before any synthesis call. An empty result is a finished answer.

**One responsibility per module.** `config.py` loads YAML. `tools/graphrag.py` retrieves. `agent.py` fits evidence into the prompt and calls the model. `server.py` and `cli.py` are the two front doors. `logging_handler.py` records the CLI run.

**The agent depends on `BaseTool`.** `Agent` holds a `GraphRAGTool`. Callers use `cached_execute`, `run`, `stream`, and `synthesize`. They do not construct Qdrant or Neo4j clients.

**Heavy clients start on first use.** Embedder, reranker, Qdrant, and Neo4j connect inside the tool. Importing `Agent` does not open those connections. The server builds `Agent` on the first request, behind a lock.

## Query path

1. CLI or HTTP handler builds `Agent.from_config()`.
2. Phase 1 calls `graphrag.cached_execute` with the query, target, optional source, and limit.
3. If `found` is false, the response is `No evidence found for this query.`
4. If `found` is true, Phase 2 trims evidence to the token budget and calls the primary model, or the fallback if the primary health check fails.
5. The CLI writes `log/{execution_id}.json` and appends `log/summary.jsonl`.

The HTTP API can stop after step 2. `POST /api/match` caches the evidence. `POST /api/synthesis/stream` resumes at step 4 with that id.

## Failure behaviour

A tool that cannot reach Qdrant or Neo4j raises `GraphRAGUnavailableError`. The API returns `503` `retrieval_unavailable`. Other tools are not involved, because there are no other tools.

Model failures become `LLMUnavailableError` and HTTP `503` `synthesis_unavailable`. A prompt that cannot hold any evidence becomes HTTP `422`.

## Adding capability

A new retrieval behaviour belongs in `GraphRAGTool` or in `agentic_reasoning.graphrag` in YAML. A second external data source would be a new `BaseTool` plus a deliberate change in `Agent`, which today always calls GraphRAG and only GraphRAG. Do not describe the runtime as a tool-picking loop.
