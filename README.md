# Clinical Trials Matching Platform

Retrieve evidence from a medical PDF, then answer from that evidence. Ingestion extracts the text, chunks it, embeds it in Qdrant, and writes a knowledge graph to Neo4j. The reasoning API searches both stores and sends the retrieved passages to an LLM.

The public demo is [demo.ronitsaxena.in](https://demo.ronitsaxena.in). It serves one frozen document, the WHO HEARTS hypertension protocol (`WHO-NMH-NVI-19.8`). Setup for that host is in [`deploy/demo/README.md`](deploy/demo/README.md).

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Made with Python](https://img.shields.io/badge/Python-3.12-blue)](https://python.org)
[![Docker](https://img.shields.io/badge/Docker-Compose-2496ED)](https://docker.com)

---

https://github.com/user-attachments/assets/f4dd970b-4de6-4a6c-9e50-d3c7d2aaed4c

The clip is the current UI. An older walkthrough is still at [ronitsaxena.in](https://www.ronitsaxena.in/projects/clinical-trial-matching-api/).

---

## Repository

This is the repository you clone and the one the hosted demo deploys. The modules below were brought in from earlier projects. Architecture notes live in [`clinical-platform-manifest`](https://github.com/ronit22203/clinical-platform-manifest).

| Module | Earlier repo | What it does here |
| --- | --- | --- |
| `data-acquisition` | [`aws-data-acquisition`](https://github.com/ronit22203/aws-data-acquisition) | Downloads PDFs (medRxiv by default) |
| `data-ingestion` | [`ingestion-layer-graphrag`](https://github.com/ronit22203/ingestion-layer-graphrag) | Surya OCR, cleaning, chunking, Qdrant, Neo4j |
| `agentic-reasoning` | [`clinical-graphrag-agents`](https://github.com/ronit22203/clinical-graphrag-agents) | Retrieval, then synthesis |
| `core-llm-inference` | [`core-llm-inference`](https://github.com/ronit22203/core-llm-inference) | Optional local SGLang server |
| `palantir-blueprint` | — | React + Blueprint.js UI |

Local synthesis uses Ollama (`medgemma:4b`) or LM Studio. The hosted demo sends synthesis to Packet Token Factory and does not run Surya or the ingestion API. Graph extraction during ingest uses Ollama at `localhost:11434`.

## Quickstart

```bash
git clone https://github.com/ronit22203/clinical-trials-matching-platform
cd clinical-trials-matching-platform
make bootstrap          # Python and Node deps, and .env.local from the example
make up                 # Neo4j and Qdrant
ollama pull medgemma:4b # graph extraction and the default reasoning model
make fetch MAX_PDFS=2   # medRxiv PDFs; or place your own under data/pdfs
make ingest             # OCR, chunk, embed, graph
make reasoning-run-query QUERY="What is the starting treatment in this protocol?"
```

`make dev` starts Ollama if needed, the reasoning API on `:8000`, the ingestion API on `:8002`, and the UI on `:5173`.

To ingest one PDF you already have, from `data-ingestion`:

```bash
.venv/bin/python scripts/run_pipeline.py --config ../config/app.yaml --input-dir ../data/pdfs --max-pdfs 1
```

Stop Qdrant and Neo4j before `make demo-snapshot`. The snapshot script refuses to copy a live database.

## Local services

| Service | URL | Notes |
| --- | --- | --- |
| Neo4j Browser | http://localhost:7474 | `neo4j` / `testpassword` on a fresh local volume |
| Qdrant | http://localhost:6333/dashboard | collection `medical_papers` |
| Reasoning API | http://localhost:8000 | |
| Ingestion API | http://localhost:8002 | not used by the hosted demo |
| UI | http://localhost:5173 | `make blueprint-dev` |

An existing Neo4j directory keeps the password it was created with. `NEO4J_AUTH` applies only on the first boot.

## Make targets

```bash
make help
make up
make down
make fetch MAX_PDFS=2
make ingest N=2
make reasoning-serve            # API on :8000
make blueprint-dev              # UI on :5173
make reasoning-download-models  # BGE embedder and reranker
make demo-snapshot              # after Qdrant and Neo4j are stopped
make demo-up                    # hosted stack, docker-compose.demo.yml
```

`make help` lists the rest, including benchmarks and the SGLang targets.

## Configuration

`config/app.yaml` is the non-secret config. `.env.local` is gitignored and is created by `make bootstrap` from `.env.local.example`.

The reasoning model is `ollama/medgemma:4b` unless `LLM_MODEL` is set. The value must include a provider prefix: `ollama/`, `lmstudio/`, or `sglang/`. A bare Hugging Face id is not enough. Token Factory uses `sglang/<model id>` with `SGLANG_BASE_URL` and `LLM_API_KEY`.

## Prerequisites

- Docker Desktop with Compose v2
- Python 3.12 and Node.js 20
- [Ollama](https://ollama.com) with `medgemma:4b`, or [LM Studio](https://lmstudio.ai) on `http://localhost:1234/v1`
- For a GPU inference server, the `inference-*` Make targets in `core-llm-inference`

## Troubleshooting

**Port already in use.** `lsof -i :7474` (Neo4j), `:6333` (Qdrant), `:8000` (reasoning), `:8002` (ingestion), `:5173` (UI). `make dev-kill` clears `:8000`, `:8002`, and `:5173`.

**Neo4j authentication failed.** The data directory already has a password. Use that password, or wipe the local volume with `docker compose -f docker-compose.local.yml down` and remove `data/neo4j` before `make up`. `down -v` does not remove these bind mounts.

**No model response.** Ollama: `ollama serve` in another terminal, and `ollama pull medgemma:4b`. LM Studio: the server must be on `http://localhost:1234/v1`. Token Factory: `make demo-smoke-llm` after `LLM_API_KEY` and `SGLANG_BASE_URL` are set. The smoke command does not print the key.

**Empty knowledge graph.** The graph stage calls Ollama. If it is down, ingest logs `kg_extractor_unavailable` and writes no relationships.

**Qdrant looks unhealthy locally.** `docker-compose.local.yml` healthchecks with `curl`, which that image does not include. The API on `:6333` can still be fine. The demo compose file checks the port directly.

## Data layout

```
data/
├── pdfs/             # input PDFs
├── artifacts/        # OCR, markdown, cleaned text, chunks
├── models/           # BGE embedder and reranker
├── neo4j/            # graph database
├── qdrant/           # vector database
└── demo-snapshots/   # restorable demo corpora (gitignored)
```

PDFs and snapshots are not committed.

## Hosted demo

The VM runs Caddy, the reasoning API, Qdrant, and Neo4j. Synthesis goes to Packet Token Factory. Publish a new corpus by snapshotting a stopped local database, copying the tarball to `/opt/demo/data/demo-snapshots/`, and running `deploy/demo/rollback-snapshot.sh`. The steps, login hash, and rate limits are in [`deploy/demo/README.md`](deploy/demo/README.md).
