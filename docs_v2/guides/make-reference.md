# Make Reference

Every target lives in the repository root `Makefile`. `make help` prints the live list. There are no module Makefiles.

Names are grouped: `reasoning-*`, `ingestion-*`, `acquisition-*`, `blueprint-*`, `inference-*`.

## Everyday targets

| Target | What it does |
|--------|----------------|
| `make help` | List targets |
| `make bootstrap` | Python and Node dependencies, and `.env.local` from the example |
| `make up` / `make down` | Start or stop Neo4j and Qdrant |
| `make status` | Containers and artifact counts |
| `make metrics` | Services, Qdrant, Neo4j, inference, latest benchmark |
| `make validate` | Check Ollama, Qdrant, and Neo4j |
| `make dev` | Ollama if needed, reasoning `:8000`, ingestion `:8002`, UI `:5173` |
| `make dev-kill` | Stop processes on `:8000`, `:8002`, and `:5173` |
| `make auth-setup` | Print a bcrypt hash and JWT secret. `PASSWORD=admin` by default |
| `make serve` | Reasoning CLI. This does not start the HTTP API or the UI |

## Data

| Target | Parameters | What it does |
|--------|------------|----------------|
| `make fetch` | `MAX_PDFS=<n>` `SOURCE=<name>` | Download PDFs. Alias of `acquisition-fetch` |
| `make ingest` | `N=<max-pdfs>` | Stages 1–5, then the knowledge graph |
| `make acquisition-install` | — | Acquisition virtualenv |
| `make acquisition-test` | — | Acquisition tests |
| `make acquisition-source-search` | `SOURCE=<name> SEARCH_QUERY=...` | Search one fetcher |
| `make acquisition-source-fetch` | `SOURCE=<name> RECORD_ID=... PDF_TYPE=paper\|supplementary` | Fetch one record |
| `make acquisition-source-validate` | `SOURCE=<name>` | Check a fetcher |

Source names in config include `medrxiv`, `biorxiv`, `pubmed`, and `clinicaltrials`.

## Ingestion

| Target | Parameters | What it does |
|--------|------------|----------------|
| `make ingestion-install` | — | Python 3.11 virtualenv and requirements |
| `make ingestion-run` | `N=<max-pdfs> SKIP=<stage>` | Pipeline. `SKIP` is `ocr`, `convert`, `clean`, `chunk`, `vectorize`, or `graph` |
| `make ingestion-api` | — | Ingestion HTTP API on `:8002` |
| `make ingestion-inspect` | — | Summarise artifact directories |
| `make ingestion-neo4j-build` | — | Extract triplets from existing chunks |
| `make ingestion-neo4j-stats` | — | Node and relationship counts |
| `make ingestion-neo4j-delete` | — | Delete graph data |
| `make ingestion-list-documents` | — | Documents recorded in `data/determinism.db` |
| `make ingestion-list-executions` | `DOC=<uuid>` | Runs of one document |
| `make ingestion-test` | — | Ingestion pytest suite |

`ingestion-qdrant-up`, `ingestion-qdrant-down`, `ingestion-qdrant-logs`, `ingestion-qdrant-clear`, and `ingestion-qdrant-delete` operate on the ingestion Compose Qdrant. Day-to-day local Qdrant is `make up`.

## Reasoning

| Target | Parameters | What it does |
|--------|------------|----------------|
| `make reasoning-install` | — | Virtualenv and editable install |
| `make reasoning-run` | — | Interactive CLI. Retrieval, then a streamed answer |
| `make reasoning-run-query` | `QUERY="..."` | One question |
| `make reasoning-serve` | — | HTTP API on `:8000` |
| `make reasoning-test` | — | Reasoning pytest suite |
| `make reasoning-download-models` | — | BGE embedder and reranker into `data/models` |
| `make reasoning-graphrag-up` / `down` | — | Qdrant and Neo4j only |
| `make reasoning-sglang-run` | — | CLI against `SGLANG_BASE_URL` |
| `make reasoning-sglang-run-query` | `QUERY="..."` | One question against SGLang |
| `make test-suite` | — | Root `tests/` suite |

## UI and demo

| Target | What it does |
|--------|----------------|
| `make blueprint-install` | `npm install` in `palantir-blueprint` |
| `make blueprint-dev` | Vite dev server on `:5173` |
| `make blueprint-build` | `tsc` and production bundle in `palantir-blueprint/dist` |
| `make blueprint-preview` | Build, then preview on `:4173` |
| `make simple-ui-serve` | Legacy static UI on `:3000` |
| `make demo-smoke-llm` | Probe the Token Factory model. Does not print the key |
| `make demo-snapshot` | Tar Qdrant, Neo4j, and the BGE cache. Stop both databases first |
| `make demo-up` / `make demo-down` | Hosted demo Compose stack |
| `make demo` | Rebuild and restart the demo reasoning API and UI |

## Inference

`inference-install`, `inference-serve`, `inference-serve-fg`, `inference-stop`, `inference-status`, and `inference-benchmark` run the optional SGLang server in `core-llm-inference`. `inference-docker-*` builds and runs that image. `inference-ollama-install` and `inference-ollama-serve` install Ollama on a GPU host.

## Benchmarks

| Target | What it does |
|--------|----------------|
| `make benchmark-sepsis` | Ingest the sepsis paper and query it |
| `make benchmark-retrieval` | Recall, precision, NDCG, MRR |
| `make benchmark-extraction` | Entity and relation scores against Neo4j |
| `make benchmark-inference` | Time to first token and throughput |
| `make benchmark-reasoning` | Two-phase answers on the golden queries |
| `make golden-answers` | Write reference answers with the benchmark model |
| `make benchmark-answers` | Judge local answers against those references |
| `make benchmark-all` | Full harness and report |
| `make deterministic-run` | Wipe, ingest, graph, benchmark, one `manifest.json` |

## Cleanup

| Target | Effect |
|--------|--------|
| `make clean` | Ingestion caches and logs |
| `make clean-all` | Ingestion outputs and caches |
| `make clean-artifacts` | Generated artifacts across the repo |
| `make clean-ocr` / `clean-md` / `clean-chunks` | One artifact stage |
| `make clean-vectors` | Delete the Qdrant collection named in config |
| `make clean-graph` | Delete Neo4j graph data |
| `make clean-hard` | Artifacts, vectors, and graph |
| `make reasoning-clean` | Reasoning caches and `log/` |
| `make blueprint-clean` | `node_modules` and `dist` |

`make help` parses the `##` comment on each target. Add new targets in the root Makefile with that comment.
