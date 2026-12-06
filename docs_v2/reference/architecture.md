# System Architecture

## Overview

The Clinical Trials Matching Platform reads a medical PDF, stores it as vectors and a knowledge graph, then answers questions from that stored evidence. Retrieval always runs before the language model. If retrieval finds nothing, the model is not called.

Local development keeps Neo4j, Qdrant, and the default synthesis model on the same machine. The public demo freezes one already-ingested corpus and sends synthesis to an OpenAI-compatible API. Secrets stay in `.env.local`. Non-secret policy stays in `config/app.yaml`.

## Module topology

```
data-acquisition
  medRxiv, bioRxiv, PubMed, ClinicalTrials.gov
  PDFs land in data/pdfs/  (local disk by default)
        |
        v
data-ingestion
  1 OCR (Surya)            -> data/artifacts/extract/
  2 Markdown conversion    -> data/artifacts/convert/
  3 Cleaning and PII       -> data/artifacts/clean/
  4 Chunking               -> data/artifacts/chunk/
  5 Embeddings             -> Qdrant
  6 Triplet extraction     -> Neo4j
        |
        v
agentic-reasoning
  Phase 1: GraphRAG search (Qdrant + Neo4j), always
  Phase 2: LLM writes only from those passages
  FastAPI on :8000
        |
        v
palantir-blueprint
  Vite + React on :5173
  Login, evidence, synthesis stream, ingestion progress
```

`core-llm-inference` is an optional local SGLang server. The default model is Ollama `medgemma:4b`. `simple-ui/` is a legacy static page and is not the current interface.

## Data flow

1. **Acquisition.** `make fetch` downloads PDFs. The checked-in storage chain is local disk at priority 1. S3 and Azure definitions remain in config for an explicitly configured cloud chain.

2. **Ingestion.** `make ingest` runs OCR through vectorisation, then builds the graph. Each stage writes a file under `data/artifacts/` so a bad later stage can be checked against the earlier file. Chunk IDs in Qdrant are deterministic, so a retry updates the same points.

3. **Retrieval.** `GraphRAGTool` searches one target at a time: `literature` or `patient_context`. Patient search requires an exact document filter. Literature search rejects a patient source. Vector hits are reranked, then graph facts from Neo4j are attached. Hits below `min_relevance_score` are dropped.

4. **Synthesis.** `Agent` sends the question plus a token-bounded evidence block to the model. The system prompt requires answers from that block, with `[chunk_id=N]` citations. An empty retrieval returns `No evidence found for this query.` and skips the model. If the primary model is down, the configured fallback is tried before any visible output.

5. **Presentation.** The UI calls `POST /api/match`, then `POST /api/synthesis/stream` with the returned `evidenceId`. Vite proxies `/api/ingest*` to the ingestion API on `:8002` and other `/api*` routes to reasoning on `:8000`.

## Services

| Service | How it runs | Port | Role |
|---------|-------------|------|------|
| Neo4j | Docker Compose, or native binaries | 7474, 7687 | Knowledge graph |
| Qdrant | Docker Compose, or native binaries | 6333 | Vector index, collection `medical_papers` |
| Reasoning API | `make reasoning-serve` or `make dev` | 8000 | Retrieval and synthesis |
| Ingestion API | `make dev` | 8002 | Upload a PDF and stream pipeline progress |
| Blueprint UI | `make blueprint-dev` or `make dev` | 5173 | Current interface |
| Ollama | Host process | 11434 | Default local synthesis and graph extraction |

## Configuration

`config/app.yaml` is the non-secret source of truth. `agentic-reasoning` loads its section through Pydantic. Acquisition and ingestion load their sections as dictionaries. `${VAR}` and `${VAR:-default}` expand from the environment after `.env.local` is read. A variable already set in the environment is not overwritten.

The reasoning model must include a provider prefix: `ollama/`, `lmstudio/`, or `sglang/`. Unset `LLM_MODEL` keeps `ollama/medgemma:4b`.

## What this system does not do

The model does not choose tools. PubMed, openFDA, ClinicalTrials.gov, and a filesystem MCP tool are not part of the running agent. There is one tool, GraphRAG, and it always runs first. There is no Next.js app and no `POST /api/query` endpoint.
