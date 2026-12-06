# Clinical reasoning

Python 3.12. Qdrant, Neo4j, Ollama, and Pydantic v2. Run every `make` command from the repository root.

This module answers a question from evidence it retrieves first. `Agent` in `src/agent.py` always runs `GraphRAGTool`, then asks the configured model to write from those passages. If nothing relevant is found, the reply is `No evidence found for this query.` and the model is not called.

Configuration is the `agentic_reasoning` section of `../config/app.yaml`. There is one agent and one tool. Model, prompt, token budget, and retrieval settings change there.

## Run

```bash
make reasoning-install
make up
make reasoning-download-models
make reasoning-run-query QUERY="What is the starting treatment in this protocol?"
```

`make reasoning-run` is the interactive CLI. `make reasoning-serve` is the HTTP API on port 8000. The default model is `ollama/medgemma:4b` unless `LLM_MODEL` is set to `ollama/…`, `lmstudio/…`, or `sglang/…`.

Direct module invocation, from this directory:

```bash
.venv/bin/python -m src query "What is HbA1c in this document?"
.venv/bin/python -m src query "..." --no-stream
.venv/bin/python -m src interactive
```

## What runs

```
config/app.yaml
    agentic_reasoning.agent
    agentic_reasoning.graphrag
        |
        v
Agent
  Phase 1  GraphRAGTool.cached_execute
           Qdrant cosine search + Neo4j facts + reranker
  Phase 2  llm_factory.build_llm
           answer only from the evidence block
        |
        v
CLI log/   or   FastAPI /api/match then /api/synthesis
```

Literature and a patient upload are separate retrieval targets. They are not merged.

## Layout

```
src/
├── agent.py            # two-phase Agent
├── cli.py              # query and interactive commands
├── config.py           # Pydantic load of app.yaml
├── llm_factory.py      # ollama / lmstudio / sglang
├── server.py           # FastAPI
├── auth.py
├── logging_handler.py  # log/{id}.json and log/summary.jsonl
└── tools/
    ├── base.py         # BaseTool.cached_execute
    └── graphrag.py     # the only tool
```

## Docs

| Page | Contents |
|------|----------|
| [architecture.md](docs/architecture.md) | How a query moves through the module |
| [agent_system.md](docs/agent_system.md) | `Agent` methods and the token budget |
| [config_system.md](docs/config_system.md) | YAML load and validation |
| [tool_system.md](docs/tool_system.md) | `GraphRAGTool` |
| [cli_interface.md](docs/cli_interface.md) | Click commands |
| [logging_system.md](docs/logging_system.md) | Execution JSON |
| [data_schemas.md](docs/data_schemas.md) | Pydantic models |

The platform-level description is `docs_v2/reference/architecture.md` at the repo root.
