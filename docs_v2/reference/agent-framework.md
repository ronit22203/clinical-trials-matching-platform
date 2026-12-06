# Agent Framework

`agentic-reasoning` is a two-phase pipeline. Phase 1 always searches the knowledge base. Phase 2 asks the language model to write from those passages. The model does not choose tools and does not answer when retrieval returns nothing.

The entry point is `Agent` in `agentic-reasoning/src/agent.py`. It is constructed from the `agentic_reasoning` section of `config/app.yaml`.

## Configuration

There is one agent, not a registry of named agents.

```yaml
agentic_reasoning:
  agent:
    model: ${LLM_MODEL:-ollama/medgemma:4b}
    fallback_model: ${LLM_FALLBACK_MODEL:-ollama/medgemma:4b}
    health_check_timeout_seconds: 2
    context_window_tokens: 8192
    prompt_safety_margin_tokens: 256
    system_prompt: >-
      Answer ONLY from the [EVIDENCE] block...
    model_params:
      temperature: 0.1
      max_tokens: 2048
      top_p: 0.9
  graphrag:
    config:
      qdrant_url: ${QDRANT_URL}
      collection: medical_papers
      embedding_model: BAAI/bge-small-en-v1.5
      reranker_model: BAAI/bge-reranker-base
      min_relevance_score: 0.35
```

`model` and `fallback_model` use `provider/model-name`. `llm_factory.build_llm()` routes the prefix:

| Prefix | Default URL | Override |
|--------|-------------|----------|
| `ollama/` | `http://localhost:11434` | `LLM_BASE_URL` or `OLLAMA_BASE_URL` |
| `lmstudio/` | `http://localhost:1234/v1` | `LM_STUDIO_BASE_URL` |
| `sglang/` | `http://localhost:30000/v1` | `SGLANG_BASE_URL`, and `LLM_API_KEY` when the server requires a bearer token |

`max_tokens` reserves output. `prompt_safety_margin_tokens` absorbs tokenizer error. The rest of `context_window_tokens` is the prompt budget. Evidence that does not fit is dropped from the prompt. The cached retrieval result is left unchanged.

## Phase 1 — retrieval

`GraphRAGTool.cached_execute()` runs before the model sees the question.

- The request names exactly one target: `literature` or `patient_context`.
- Patient retrieval filters Qdrant by `(scope, source)` and Neo4j by `(scope, source_slug)`.
- Literature retrieval rejects a patient source.
- The query is embedded with `BAAI/bge-small-en-v1.5`, the same model ingestion used.
- Hits below `min_relevance_score` are rejected. Remaining hits are over-fetched, reranked with the configured cross-encoder, and cut to `top_k`.
- An empty outcome is explicit: `source_mismatch`, `source_not_indexed`, or `no_relevant_evidence`.

Qdrant, Neo4j, the embedder, and the reranker connect on first use. `cached_execute()` keys the cache on the full request, so target, source, query, and limit stay separate.

## Phase 2 — synthesis

`Agent.synthesize()` builds a user message with `[QUERY]` and `[EVIDENCE]`. The system prompt forbids answers from model memory when evidence is present, and requires a closed `[chunk_id=N]` tag for each cited fact.

If `found` is false, the pipeline returns `No evidence found for this query.` and does not call a model.

Before synthesis, the process health-checks the primary provider. A failed primary uses `fallback_model` only before any token is shown. A failure after that becomes `synthesis_unavailable` (HTTP 503). A prompt that cannot fit any evidence becomes `synthesis_input_too_large` (HTTP 422).

## How to run it

```bash
make reasoning-run-query QUERY="What is the starting treatment in this protocol?"
make reasoning-run          # interactive CLI
make reasoning-serve        # HTTP API on :8000
```

The CLI streams tokens after retrieval. `--no-stream` waits for the full `RunResult`. Both paths log a JSON execution record under `agentic-reasoning/log/`.

The HTTP API splits the phases: `POST /api/match` retrieves and caches evidence, then `POST /api/synthesis` or `POST /api/synthesis/stream` writes from that `evidenceId`. See [API Reference](api-reference.md).
