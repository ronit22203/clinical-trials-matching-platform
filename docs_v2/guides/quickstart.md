# Quickstart

Local run: download a couple of PDFs, ingest them, then ask a question against what was stored. The root [README](../../README.md) is the short version of this page.

## Prerequisites

| Requirement | Notes |
|-------------|-------|
| Docker Desktop with Compose v2 | Neo4j and Qdrant |
| Python 3.12 | Reasoning and acquisition. Ingestion uses Python 3.11 via its Make target |
| Node.js 20 | Blueprint UI |
| [Ollama](https://ollama.com) | Default model `medgemma:4b` for graph extraction and answers |
| GNU Make | Pre-installed on macOS and Linux |

LM Studio on `http://localhost:1234/v1` can replace Ollama when `LLM_MODEL` is `lmstudio/<id>`.

## 1. Clone and install

```bash
git clone https://github.com/ronit22203/clinical-trials-matching-platform
cd clinical-trials-matching-platform
make bootstrap
ollama pull medgemma:4b
```

`make bootstrap` creates the Python environments and Node modules, and copies `.env.local.example` to `.env.local` when that file is missing. One `.env.local` at the repo root is enough. Set `NEO4J_PASSWORD` there before the first `make up` if you do not want the default `testpassword`.

## 2. Start databases

```bash
make up
make validate
```

`make up` starts Neo4j and Qdrant with Docker, or with `shell/start_services.sh` when Docker is not running. Neo4j Browser is `http://localhost:7474`. Qdrant dashboard is `http://localhost:6333/dashboard`.

An existing `data/neo4j` directory keeps the password it was created with. `NEO4J_AUTH` applies only on the first boot.

## 3. Fetch and ingest

```bash
make fetch MAX_PDFS=2
make ingest N=2
```

Or put your own PDFs in `data/pdfs/` and run `make ingest`. Ingest runs OCR, conversion, cleaning, chunking, and Qdrant, then builds the Neo4j graph. Graph extraction calls Ollama at `localhost:11434`. If Ollama is down, the log says `kg_extractor_unavailable` and no relationships are written.

```bash
make status
make ingestion-neo4j-stats
```

## 4. Ask a question

```bash
make reasoning-run-query QUERY="What is the starting treatment in this protocol?"
```

`make reasoning-run` opens the interactive CLI. `make dev` starts Ollama if needed, the reasoning API on `:8000`, the ingestion API on `:8002`, and the UI on `:5173`.

The model used for answers is `ollama/medgemma:4b` unless `LLM_MODEL` is set. The value needs a provider prefix: `ollama/`, `lmstudio/`, or `sglang/`.

## 5. Sign in to the UI

```bash
make auth-setup PASSWORD=admin
```

Paste `AUTH_PASSWORD_HASH` and `AUTH_JWT_SECRET` into `.env.local`, then restart `make dev`. The username defaults to `admin`.

## Common problems

| What you see | What to do |
|--------------|------------|
| Port already in use | `lsof -i :7474`, `:6333`, `:8000`, `:8002`, `:5173`. `make dev-kill` clears 8000, 8002, and 5173 |
| Neo4j authentication failed | Use the password already stored in `data/neo4j`, or stop Compose and remove `data/neo4j` before `make up`. `down -v` does not remove these bind mounts |
| No model response | `ollama serve` and `ollama pull medgemma:4b` |
| Empty knowledge graph | Graph extraction needs Ollama. Re-run `make ingestion-neo4j-build` after it is up |
| Qdrant looks unhealthy locally | The local Compose healthcheck calls `curl`, which that image does not include. The API on `:6333` can still be fine |

## Stop

```bash
make down          # stop Neo4j and Qdrant, keep the data directories
make dev-kill      # stop the API and UI processes
```
