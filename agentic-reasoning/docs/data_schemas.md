# Schemas

Pydantic models live in `src/config.py`. `server.py` adds the two synthesis request bodies.

## ModelParams

`temperature` (default 0.1), `max_tokens` (default 1024, must be positive), `top_p` (0.9), `frequency_penalty` (0), `presence_penalty` (0). The checked-in YAML sets `max_tokens` to 2048.

## RetrievalTarget

`name`, `collection`, and `scope`, each a non-empty string. Used inside `GraphRAGConfig.retrieval_targets`.

## GraphRAGConfig

See [config_system.md](config_system.md). `min_relevance_score` is between -1 and 1. Duplicate target names, or duplicate collection/scope pairs, fail validation.

## AgentConfig

See [config_system.md](config_system.md). `model` and `fallback_model` must look like `provider/model-name`. The reserved output tokens plus the safety margin must be smaller than `context_window_tokens`.

## HTTP bodies

`SynthesisRequest`: `query` (string), `evidence` (list, unused by the current handler when `evidenceId` is set), `evidenceId` (optional string).

`SynthesisStreamRequest`: `query` and `evidenceId`, both required.

## Run records

`RunResult`, `SynthesisResult`, and `SynthesisStreamEvent` are dataclasses in `src/agent.py`, not YAML schemas. `SynthesisStreamEvent.type` is `meta`, `token`, `done`, or `error`.
