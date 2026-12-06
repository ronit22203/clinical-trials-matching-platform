# Execution log

The CLI writes one JSON object per `query` command through `ExecutionLogger` in `src/logging_handler.py`. Interactive mode prints the evidence summary and does not call the logger.

Files, created under the process working directory:

| File | Contents |
|------|----------|
| `log/{execution_id}.json` | One run |
| `log/summary.jsonl` | The same object, one line, appended |

`make reasoning-run` and `make reasoning-run-query` set that directory to `agentic-reasoning/`, so the files land in `agentic-reasoning/log/`.

## Fields the CLI sends

`model`, `system_instruction` (truncated at 200 characters), `user_query`, `response` (truncated at 500 characters), `latency_ms`, `tools_called: ["graphrag"]`, and `tool_responses.graphrag` as the evidence JSON. The logger also stores `execution_id`, `timestamp`, token counters, `temperature`, `top_p`, and the git commit from `git rev-parse HEAD` when that command succeeds.

`latency_ms` is the `Agent.run` duration. A streaming CLI call passes `0` because the stream path does not return a timed `RunResult`.

`router_intent` is only written when the caller passes it. The current CLI does not. There is no ReAct-versus-parallel split to filter on.

The HTTP server does not use this logger. Request logs go to the process logger, and Prometheus metrics are exposed at `GET /metrics`.
