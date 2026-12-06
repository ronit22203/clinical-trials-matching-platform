# Configuration

`src/config.py` loads `config/app.yaml` from the repository root, reads `.env.local` without overriding variables that are already set, and expands `${VAR}` and `${VAR:-default}`.

`load_config()` returns `AgentConfig`. The YAML keys are `agentic_reasoning.agent` and `agentic_reasoning.graphrag`.

## AgentConfig

| Field | Role |
|-------|------|
| `model` | `provider/model-name`. Required prefix: `ollama`, `lmstudio`, or `sglang` |
| `fallback_model` | Same format, or omitted |
| `health_check_timeout_seconds` | Probe timeout, greater than 0 and at most 30 |
| `context_window_tokens` | Full window used to size the prompt |
| `prompt_safety_margin_tokens` | Reserved slack inside that window |
| `system_prompt` | Instructions that force answers from the evidence block |
| `model_params` | `temperature`, `max_tokens`, `top_p`, `frequency_penalty`, `presence_penalty` |
| `graphrag` | `GraphRAGConfig` |

Validation rejects a model string with no slash, and rejects a budget where `max_tokens + prompt_safety_margin_tokens` is at least `context_window_tokens`.

## GraphRAGConfig

Connection fields (`qdrant_url`, `neo4j_uri`, `neo4j_username`, `neo4j_password`), `collection`, `embedding_model`, `model_cache_dir`, `scope`, `retrieval_targets`, `min_relevance_score`, `limit`, `neo4j_limit`, `reranker_model`, `retrieval_k`, `cache_ttl`, and `cache_maxsize`.

`retrieval_targets` entries have unique `name` values and unique `(collection, scope)` pairs. The live targets are literature and patient context. Patient retrieval adds source filters at request time. It does not switch those fields by editing code.

## What is not loaded

There is no `config_loader.py`, no per-agent YAML directory, and no tool YAML directory. Adding a model or a retrieval threshold is an edit to `config/app.yaml`.
