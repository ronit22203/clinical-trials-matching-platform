# Retrieval tool

The only tool is `GraphRAGTool` in `src/tools/graphrag.py`. It subclasses `BaseTool`.

## BaseTool

`execute(input)` is abstract. `cached_execute(input)` stores the result in a `TTLCache`. String input is the cache key. Any other input is JSON with sorted keys, so `target`, `source`, `query`, and `limit` do not collide.

`cache_ttl` defaults to 300 seconds. `cache_maxsize` defaults to 128. The HTTP match cache of evidence ids is separate and lives in `server.py`.

## What GraphRAG searches

`execute` accepts a string, which is treated as a literature query, or a mapping:

| Key | Meaning |
|-----|---------|
| `query` | Question text |
| `target` | `literature` or `patient_context` |
| `source` | Patient document filename. Rejected on the literature target |
| `source_slug` | Patient document slug |
| `limit` | Maximum passages after rerank |

The tool embeds the query with `BAAI/bge-small-en-v1.5`, searches the target's Qdrant collection, drops hits under `min_relevance_score`, reranks with `reranker_model` when set, and attaches Neo4j facts for the same scope. Patient hits must match the requested source. A filename mentioned in the question that does not match the active document is a `source_mismatch` empty outcome, not a silent search of another file.

## Return value

A dict with `found`, `vector_results`, `graph_facts`, `graph_anchor`, `retrieval_context`, and `empty`. `empty` is `source_mismatch`, `source_not_indexed`, or `no_relevant_evidence`, each with `message` and `action`. `found` is false in those cases.

`GraphRAGUnavailableError` means a backing store could not be opened. The API turns that into HTTP 503. A normal miss is `found: false`, not an exception.

Clients are created on first use: Qdrant, Neo4j, the embedder, and the reranker.
