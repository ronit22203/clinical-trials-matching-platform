# Agent

`src/agent.py` defines `Agent`. It loads one `AgentConfig`, builds the primary and optional fallback chat models, and holds one `GraphRAGTool`.

```python
Agent.from_config()          # reads config/app.yaml
agent.run(query)             # RunResult
agent.stream(query)          # yields synthesis tokens; sets agent.last_evidence
agent.run_json(query)        # dict for the CLI --json-output flag
agent.synthesize(query, evidence)
agent.prepare_synthesis_stream(query, evidence)
```

`run` and `stream` both retrieve first. `synthesize` and `prepare_synthesis_stream` expect evidence that was already retrieved. The HTTP handlers use the second pair so the UI can show matches before the answer starts.

## Token budget

```
prompt_budget = context_window_tokens - max_tokens - prompt_safety_margin_tokens
```

The system prompt, the query, and the `[EVIDENCE]` wrapper are counted first. Remaining tokens are filled with vector passages and then graph facts. Omitted passages stay in the cached evidence object. If nothing fits, `synthesize` raises `SynthesisInputTooLargeError`.

Token counts are an estimate, not a provider tokenizer. The safety margin exists for that gap.

## Models

`llm_factory.build_llm(config.model, **model_params)` routes on the prefix. `_select_synthesis_llm()` health-checks the primary with `health_check_timeout_seconds`. A dead primary and a live fallback set `fallback_used`. A dead fallback raises `LLMUnavailableError`. Fallback is chosen before the first visible token.

Reasoning blocks that some models wrap in think tags are stripped before the caller sees text. An unterminated think block is treated as an unavailable model.

## Results

`RunResult` carries `query`, `evidence`, `synthesis`, `latency_ms`, `synthesis_model`, and `fallback_used`. `found` follows `evidence["found"]`.

`stream` yields the fixed no-evidence sentence when retrieval misses, and yields token strings when it hits. Callers reconstruct the answer by joining those strings.
