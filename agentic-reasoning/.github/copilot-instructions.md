# Copilot instructions for agentic-reasoning

Run commands from the repository root unless a snippet says otherwise.

```bash
make reasoning-install
make reasoning-run-query QUERY="your query"
make reasoning-test
cd agentic-reasoning && .venv/bin/python -m pytest tests/test_agent.py -v
```

CLI, from this directory: `.venv/bin/python -m src query "..."` or `.venv/bin/python -m src interactive`.

## Runtime

`Agent` (`src/agent.py`) is a two-phase pipeline.

1. `GraphRAGTool.cached_execute` always runs.
2. If `found` is false, return `No evidence found for this query.` and do not call the model.
3. If `found` is true, synthesise only from that evidence.

Config is `../config/app.yaml` under `agentic_reasoning`, loaded by `src/config.py`. Models use a `provider/model-name` prefix: `ollama/`, `lmstudio/`, or `sglang/`. The default is `ollama/medgemma:4b`.

## Files

- `src/config.py` — `AgentConfig`, `GraphRAGConfig`, `ModelParams`
- `src/agent.py` — `Agent`
- `src/llm_factory.py` — provider routing and health checks
- `src/tools/base.py` — `BaseTool`
- `src/tools/graphrag.py` — the only tool
- `src/cli.py` — Click commands `query` and `interactive`
- `src/server.py` — `/api/match`, `/api/synthesis`, `/api/synthesis/stream`
- `src/logging_handler.py` — CLI execution JSON

There is no `config_loader.py`, `tools/registry.py`, `SimpleAgent`, LangGraph router, or MCP tool. Do not add a tool-picking loop. A new data source requires an explicit change to `Agent`, which currently calls GraphRAG only.
