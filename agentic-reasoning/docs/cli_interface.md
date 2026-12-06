# CLI

`src/cli.py` is a Click group. From `agentic-reasoning/`:

```bash
.venv/bin/python -m src query "What is the starting treatment?"
.venv/bin/python -m src query "..." --no-stream
.venv/bin/python -m src query "..." --json-output
.venv/bin/python -m src interactive
.venv/bin/python -m src --log-level INFO query "..."
```

From the repository root, `make reasoning-run` is `interactive` and `make reasoning-run-query QUERY="..."` is one streaming `query`.

## Commands

| Command | Behaviour |
|---------|-----------|
| `query TEXT` | Build `Agent.from_config()`, retrieve, then synthesise |
| `--stream` / `--no-stream` | Stream tokens, or wait for `Agent.run`. Default is stream |
| `--json-output` | Print `run_json` and skip the Rich panels |
| `interactive` | One agent, one question per line, no conversation history. `exit`, `quit`, or `q` stops |

Streaming prints a retrieval line, then tokens as they arrive. After the answer, the CLI prints how many vector hits and graph facts came back, and writes an execution log. Logging failures are warnings. They do not hide the answer.

Config errors during `Agent.from_config()` print the exception and exit 1.

## What the CLI does not accept

There is no `--agent`, `--parallel`, or tool list. The model and the retrieval target come from `config/app.yaml` and from the query string. HTTP clients that need `patient_context` use `POST /api/match` instead of this CLI.
