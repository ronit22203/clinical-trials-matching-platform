# Configuration Reference

All platform behaviour is controlled by `config/app.yaml`. This file is the single non-secret source of truth. Secrets are never stored here — all sensitive values are environment variable references in the form `${VAR_NAME}`, resolved at runtime.

`agentic-reasoning` validates its section with Pydantic v2 at load time. A bad model id or an impossible token budget fails before a query runs. Acquisition and ingestion read their sections as dictionaries.

---

## Services

```yaml
services:
  neo4j:
    uri: ${NEO4J_URI}          # bolt://localhost:7687
    user: ${NEO4J_USER}        # neo4j
    database: neo4j

  qdrant:
    url: ${QDRANT_URL}         # http://localhost:6333
    collection: medical_papers
```

---

## Data Ingestion

### Directory layout

```yaml
data_ingestion:
  project_root: .
  input_dir: ../data/pdfs
  output:
    ocr_dir:      ../data/artifacts/extract
    markdown_dir: ../data/artifacts/convert
    cleaned_dir:  ../data/artifacts/clean
    chunks_dir:   ../data/artifacts/chunk
```

### OCR

```yaml
  ocr:
    langs: [en]
    device: mps                   # torch device for leftover detection weights
    inference_backend: auto       # auto | llama.cpp | vllm
    image_scale: 2                # upscale factor; higher = better accuracy on small text
    confidence_threshold: 0.8     # text blocks below this score are omitted from Markdown
    save_debug_images: true       # annotated images written next to the OCR JSON
    max_pages: null               # integer to limit pages per document; null = no limit
```

### Conversion

```yaml
  conversion:
    # Present in config. The Surya v2 converter follows layout labels and does not read these.
    infer_headers: true
    preserve_spacing: true
    paragraph_gap_multiplier: 2.0
    bold_header_max_chars: 50
```

### Cleaning

```yaml
  cleaning:
    remove_phantom_links: true
    remove_images: true
    linearize_tables: true
    fix_hyphenation: true
    collapse_whitespace: true
    remove_pii: true
    fail_safe_on_pii_error: true
    language: en
    pii_entities:
      - EMAIL_ADDRESS
      - SG_NRIC
    pii_replacements:
      DEFAULT:       <REDACTED>
      EMAIL_ADDRESS: <EMAIL>
      SG_NRIC:       <NRIC_ID>
    custom_recognizers:
      - entity: SG_NRIC
        regex: (?i)[STFG]\d{7}[A-Z]
        score: 1.0
```

**Note:** `PHONE_NUMBER` is excluded from `pii_entities` by design. Scientific measurement intervals (e.g. `0.899–0.904`) match the phone number pattern and produce false positives in preprint corpora.

### Chunking

```yaml
  chunking:
    max_tokens: 500
    chunk_overlap: 50
    min_chunk_tokens: 20
    headers_to_split: ['#', '##', '###']  # treated as hard split boundaries
    respect_atomic_blocks: true            # never split code blocks or tables
```

### Vectorisation

```yaml
  vectorization:
    model_name: BAAI/bge-small-en-v1.5
    embedding_dim: 384
    device: cpu
    normalize_embeddings: false
    distance_metric: cosine
    qdrant_url: ${QDRANT_URL}
    collection_name: medical_papers
    batch_size: 64
```

### Knowledge Graph Extraction

```yaml
  knowledge_graph:
    enabled: true
    model: medgemma:4b
    chat_url: ${OLLAMA_BASE_URL}/v1/chat/completions
    fallback_model: medgemma:4b
    fallback_chat_url: ${LM_STUDIO_BASE_URL}/chat/completions
    health_timeout_seconds: 2
    max_retries: 2
    timeout_seconds: 180
    max_tokens: 1024
    max_text_chars: 1500                     # chunk text is truncated to this length before prompting
    min_chunk_chars: 50                      # chunks shorter than this are skipped
```

Graph extraction calls Ollama first. The fallback URL is LM Studio. The model name is the Ollama tag (`medgemma:4b`), not a Hugging Face id.

### Retrieval

```yaml
  retrieval:
    default_limit: 3       # number of chunks returned per query
    hybrid_search: true    # combine Qdrant vector search with Neo4j graph traversal
```

### Pipeline behaviour

```yaml
  pipeline:
    skip_existing: false   # set true to skip documents already processed in a previous run
    max_retries: 1
    parallel_workers: 1
```

### Logging

```yaml
  logging:
    level: INFO
    save_artifacts: true
    console_level: INFO
    file_level: DEBUG
    max_size_mb: 50
    backup_count: 3
```

---

## Data Acquisition

```yaml
data_acquisition:
  defaults:
    storage_mode: local
    default_source: medrxiv
    default_limit: 5
    output_dir: ../../data/pdfs
```

### Sources

Each source entry under `data_acquisition.sources` controls a fetcher:

```yaml
  sources:
    medrxiv:
      name: medrxiv
      enabled: true
      api:
        base_url: https://api.biorxiv.org
        timeout_seconds: 60
        max_retries: 3
```

### Storage providers

The checked-in chain is local disk only:

```yaml
  storage:
    providers:
      chain:
        - provider: local
          priority: 1
          default: true
```

`defaults.storage_mode` is `local`. AWS and Azure provider blocks remain in `config/app.yaml` for an explicitly configured chain. `MultiCloudStorageManager` walks `providers.chain` by priority, retries, and skips a provider after consecutive failures. The CLI defaults to `--storage-mode local`.

---

## Agentic Reasoning

There is one agent and one tool. `agentic-reasoning/src/config.py` validates this section with Pydantic.

```yaml
agentic_reasoning:
  agent:
    model: ${LLM_MODEL:-ollama/medgemma:4b}
    fallback_model: ${LLM_FALLBACK_MODEL:-ollama/medgemma:4b}
    health_check_timeout_seconds: 2
    context_window_tokens: 8192
    prompt_safety_margin_tokens: 256
    system_prompt: >-
      Answer ONLY from the [EVIDENCE] block provided in the user message.
    model_params:
      temperature: 0.1
      max_tokens: 2048
      top_p: 0.9
      frequency_penalty: 0.0
      presence_penalty: 0.0
  graphrag:
    config:
      qdrant_url: ${QDRANT_URL}
      collection: medical_papers
      embedding_model: BAAI/bge-small-en-v1.5
      neo4j_uri: ${NEO4J_URI}
      neo4j_username: ${NEO4J_USER}
      neo4j_password: ${NEO4J_PASSWORD}
      scope: literature
      min_relevance_score: 0.35
      reranker_model: BAAI/bge-reranker-base
```

`model` must be `provider/model-name`: `ollama/`, `lmstudio/`, or `sglang/`. A bare Hugging Face id fails validation. `model_params.max_tokens` plus `prompt_safety_margin_tokens` must be smaller than `context_window_tokens`.

Retrieval always runs. The YAML does not list optional tools, and there is no `agentic_reasoning.agents` or `agentic_reasoning.tools` map.

---

## Environment Variables

All environment variables are referenced in `config/app.yaml` via `${VAR_NAME}` or `${VAR:-default}`. Set them in the repo-root `.env.local`.

| Variable | Required by | Description |
|----------|-------------|-------------|
| `NEO4J_URI` | ingestion, reasoning | Bolt connection string, e.g. `bolt://localhost:7687` |
| `NEO4J_USER` | ingestion, reasoning | Neo4j username |
| `NEO4J_PASSWORD` | ingestion, reasoning | Neo4j password. A new local volume uses this on first boot |
| `QDRANT_URL` | ingestion, reasoning | Qdrant HTTP URL, e.g. `http://localhost:6333` |
| `OLLAMA_BASE_URL` | ingestion (KG), reasoning | Ollama server, e.g. `http://localhost:11434` |
| `LM_STUDIO_BASE_URL` | ingestion (KG fallback), reasoning | LM Studio base URL, e.g. `http://localhost:1234/v1` |
| `LLM_MODEL` | reasoning | Optional `provider/model-name`. Unset keeps `ollama/medgemma:4b` |
| `LLM_FALLBACK_MODEL` | reasoning | Optional fallback with the same prefix rule |
| `SGLANG_BASE_URL` | reasoning | OpenAI-compatible base URL when the model prefix is `sglang/` |
| `LLM_API_KEY` | reasoning | Bearer token for a hosted `sglang/` endpoint. Leave empty for local SGLang |
| `AUTH_USERNAME` | both APIs | Login name. Default `admin` |
| `AUTH_PASSWORD_HASH` | both APIs | Bcrypt hash from `make auth-setup` |
| `AUTH_JWT_SECRET` | both APIs | Shared signing secret so one login works on `:8000` and `:8002` |
| `REASONING_API_PORT` | reasoning | HTTP port. Default `8000` |
| `INGESTION_API_PORT` | ingestion | HTTP port. Default `8002` |

---

## Changing Configuration

1. Edit `config/app.yaml`
2. For ingestion changes: re-run `make ingest` — the pipeline is deterministic and will rebuild affected artefacts
3. For agent changes: the reasoning server reads config when the process starts — restart with `make reasoning-serve` or `make dev`
4. For acquisition changes: re-run `make fetch`

Model, prompt, retrieval thresholds, and chunk size change in YAML. Adding a new retrieval source still takes a code change in `Agent`, which always calls GraphRAG.
