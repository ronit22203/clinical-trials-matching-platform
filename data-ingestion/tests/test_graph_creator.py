"""Focused mock-based tests for graph extraction provenance and resumability."""

import json
import shutil
import sys
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

import pytest
import requests

PROJECT_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(PROJECT_ROOT))

from scripts.build_knowledge_graph import KnowledgeGraphBuilder
from src.processors.graph_creator import GraphCreator, _normalize_entity
from src.processors.relation_schema import Span


class _FakeSession:
    def __init__(self) -> None:
        self.calls: list[tuple[str, dict]] = []
        self.relationship_count = 0

    def __enter__(self) -> "_FakeSession":
        return self

    def __exit__(self, *_: object) -> None:
        return None

    def run(self, query: str, **params: object) -> MagicMock:
        self.calls.append((query, params))
        result = MagicMock()
        if "AS relationships" in query:
            result.single.return_value = {"relationships": self.relationship_count}
        else:
            result.single.return_value = {"deleted": 2}
        return result


class _FakeDriver:
    def __init__(self) -> None:
        self.session_instance = _FakeSession()

    def verify_connectivity(self) -> None:
        return None

    def session(self) -> _FakeSession:
        return self.session_instance

    def close(self) -> None:
        return None


@pytest.fixture
def artifact_dir() -> Path:
    path = Path(__file__).parent / ".graph_creator_test_artifacts"
    shutil.rmtree(path, ignore_errors=True)
    path.mkdir()
    yield path
    shutil.rmtree(path, ignore_errors=True)


@pytest.fixture
def config() -> dict:
    return {
        "neo4j": {"uri": "bolt://unused", "user": "neo4j", "password": "unused"},
        "knowledge_graph": {
            "model": "primary-model",
            "chat_url": "http://primary:30000/v1/chat/completions",
            "fallback_model": "fallback-model",
            "fallback_chat_url": "http://fallback:1234/v1/chat/completions",
            "health_timeout_seconds": 1,
            "max_retries": 1,
            "min_chunk_chars": 1,
        },
    }


@pytest.fixture
def creator(config: dict) -> GraphCreator:
    driver = _FakeDriver()
    with patch(
        "src.processors.graph_creator.GraphDatabase.driver", return_value=driver
    ):
        instance = GraphCreator(config)
    return instance


def _write_chunks(path: Path, content: str = "Metformin treats diabetes.") -> Path:
    chunks_file = path / "sample_chunks.json"
    chunks_file.write_text(
        json.dumps({"chunks": [{"content": content, "char_start": 3, "char_end": 31}]}),
        encoding="utf-8",
    )
    return chunks_file


def _response(content: str) -> SimpleNamespace:
    return SimpleNamespace(
        ok=True,
        status_code=200,
        text="",
        json=lambda: {"choices": [{"message": {"content": content}}]},
    )


def _model_list_response(model_ids: list[str]) -> SimpleNamespace:
    return SimpleNamespace(
        ok=True,
        status_code=200,
        json=lambda: {"data": [{"id": model_id} for model_id in model_ids]},
    )


def test_fallback_is_selected_before_posting_text(creator: GraphCreator) -> None:
    with (
        patch(
            "src.processors.graph_creator.requests.get",
            side_effect=[
                requests.exceptions.ConnectionError(),
                _model_list_response(["fallback-model"]),
            ],
        ) as get,
        patch(
            "src.processors.graph_creator.requests.post",
            return_value=_response('{"triplets":[]}'),
        ) as post,
    ):
        assert creator.extract_triplets("A" * 60) == []

    assert get.call_args_list[0].args[0] == "http://primary:30000/v1/models"
    assert get.call_args_list[1].args[0] == "http://fallback:1234/v1/models"
    assert post.call_args.args[0] == "http://fallback:1234/v1/chat/completions"
    assert post.call_args.kwargs["json"]["model"] == "fallback-model"


@pytest.mark.parametrize(
    ("chat_url", "expected"),
    [
        (
            "http://localhost:1234/v1/chat/completions",
            "http://localhost:1234/v1/models",
        ),
        (
            "http://localhost:1234/chat/completions",
            "http://localhost:1234/models",
        ),
        (
            "http://localhost:1234/openai/chat/completions?token=ignored",
            "http://localhost:1234/openai/models",
        ),
        ("http://localhost:1234/v1", "http://localhost:1234/v1/models"),
    ],
)
def test_health_url_derives_model_list_route(chat_url: str, expected: str) -> None:
    assert GraphCreator._health_url(chat_url) == expected


def test_endpoint_health_requires_a_loaded_model(creator: GraphCreator) -> None:
    with patch(
        "src.processors.graph_creator.requests.get",
        return_value=_model_list_response(["publisher/primary-model"]),
    ):
        assert creator._is_endpoint_healthy(creator._primary_endpoint) is True

    with patch(
        "src.processors.graph_creator.requests.get",
        return_value=_model_list_response([]),
    ):
        assert creator._is_endpoint_healthy(creator._primary_endpoint) is False


@pytest.mark.parametrize(
    "payload",
    [
        {},
        {"data": "not-a-list"},
        {"data": [{}]},
        {"data": [{"id": "  "}]},
    ],
)
def test_endpoint_health_rejects_malformed_model_lists(
    creator: GraphCreator, payload: object
) -> None:
    response = SimpleNamespace(ok=True, status_code=200, json=lambda: payload)
    with patch(
        "src.processors.graph_creator.requests.get", return_value=response
    ):
        assert creator._is_endpoint_healthy(creator._primary_endpoint) is False


def test_endpoint_health_rejects_unverified_server_alias(
    creator: GraphCreator,
) -> None:
    with patch(
        "src.processors.graph_creator.requests.get",
        return_value=_model_list_response(["server-managed-alias"]),
    ):
        assert creator._is_endpoint_healthy(creator._primary_endpoint) is False


def test_endpoint_health_rejects_wrong_qualified_namespace(
    creator: GraphCreator,
) -> None:
    endpoint = (
        "primary",
        creator._primary_endpoint[1],
        "expected/primary-model",
    )
    with patch(
        "src.processors.graph_creator.requests.get",
        return_value=_model_list_response(["other/primary-model"]),
    ):
        assert creator._is_endpoint_healthy(endpoint) is False


def test_endpoint_health_rejects_transport_failure(creator: GraphCreator) -> None:
    with patch(
        "src.processors.graph_creator.requests.get",
        side_effect=requests.exceptions.ConnectionError("offline"),
    ):
        assert creator._is_endpoint_healthy(creator._primary_endpoint) is False


def test_unavailable_extractor_does_not_mark_progress(
    creator: GraphCreator, artifact_dir: Path
) -> None:
    chunks_file = _write_chunks(artifact_dir)
    with patch(
        "src.processors.graph_creator.requests.get",
        side_effect=requests.exceptions.ConnectionError(),
    ), patch("src.processors.graph_creator.requests.post") as post:
        assert creator.process_chunks_file(chunks_file) == 0

    manifest = json.loads((artifact_dir / ".kg_progress.json").read_text())
    document = manifest["documents"]["sample_chunks"]
    assert document["processed_chunks"] == []
    assert document["complete"] is False
    post.assert_not_called()


def test_legacy_and_fingerprint_changes_purge_before_rebuild(
    creator: GraphCreator, artifact_dir: Path
) -> None:
    chunks_file = _write_chunks(artifact_dir)
    (artifact_dir / ".kg_progress.json").write_text(
        json.dumps({"sample_chunks": [0]}), encoding="utf-8"
    )
    creator.extract_triplets = MagicMock(return_value=[])
    creator.write_triplets = MagicMock(return_value=0)
    creator.purge_source = MagicMock(return_value=0)

    assert creator.process_chunks_file(chunks_file) == 0
    manifest = json.loads((artifact_dir / ".kg_progress.json").read_text())
    document = manifest["documents"]["sample_chunks"]
    assert manifest["version"] == 2
    assert document["processed_chunks"] == [0]
    assert document["zero_triplet_chunks"] == [0]
    creator.purge_source.assert_called_once_with("sample_chunks", "literature")

    _write_chunks(artifact_dir, "Changed clinical relation content.")
    assert creator.process_chunks_file(chunks_file) == 0
    assert creator.purge_source.call_count == 2
    assert creator.extract_triplets.call_count == 2


def _completed_manifest(creator: GraphCreator, chunks_file: Path, triplet_count: int) -> None:
    data = json.loads(chunks_file.read_text(encoding="utf-8"))
    manifest = {
        "version": 2,
        "documents": {
            chunks_file.stem: {
                "fingerprint": creator._document_fingerprint(data),
                "scope": "literature",
                "processed_chunks": [0],
                "zero_triplet_chunks": [],
                "triplet_count": triplet_count,
                "complete": True,
            }
        },
    }
    (chunks_file.parent / ".kg_progress.json").write_text(
        json.dumps(manifest), encoding="utf-8"
    )


def test_missing_graph_rebuilds_completed_source(
    creator: GraphCreator, artifact_dir: Path
) -> None:
    chunks_file = _write_chunks(artifact_dir)
    _completed_manifest(creator, chunks_file, triplet_count=4)
    creator._driver.session_instance.relationship_count = 0
    creator.extract_triplets = MagicMock(
        return_value=[{"head": "A", "relation": "TREATS", "tail": "B", "tier": 1}]
    )
    creator.write_triplets = MagicMock(return_value=1)

    assert creator.process_chunks_file(chunks_file) == 1

    count_query, count_params = creator._driver.session_instance.calls[0]
    assert "RETURN count(r) AS relationships" in count_query
    assert count_params == {"source": "sample_chunks", "scope": "literature"}
    purge_query, _ = creator._driver.session_instance.calls[1]
    assert "DELETE r" in purge_query
    creator.extract_triplets.assert_called_once()
    manifest = json.loads((artifact_dir / ".kg_progress.json").read_text())
    assert manifest["documents"]["sample_chunks"]["triplet_count"] == 1


def test_completed_source_with_stored_relationships_is_not_reextracted(
    creator: GraphCreator, artifact_dir: Path
) -> None:
    chunks_file = _write_chunks(artifact_dir)
    _completed_manifest(creator, chunks_file, triplet_count=4)
    creator._driver.session_instance.relationship_count = 4
    creator.extract_triplets = MagicMock(return_value=[])

    assert creator.process_chunks_file(chunks_file) == 0
    creator.extract_triplets.assert_not_called()


def test_zero_triplet_source_is_not_rebuilt_when_graph_is_empty(
    creator: GraphCreator, artifact_dir: Path
) -> None:
    chunks_file = _write_chunks(artifact_dir)
    _completed_manifest(creator, chunks_file, triplet_count=0)
    creator._driver.session_instance.relationship_count = 0
    creator.extract_triplets = MagicMock(return_value=[])

    assert creator.process_chunks_file(chunks_file) == 0
    creator.extract_triplets.assert_not_called()
    assert creator._driver.session_instance.calls == []


def test_relationships_are_source_scoped_and_purge_preserves_entities(
    creator: GraphCreator,
) -> None:
    assert creator.write_triplets(
        [
            {
                "head": "Metformin",
                "relation": "TREATS",
                "tail": "Diabetes",
                "tier": 1,
            }
        ],
        "paper_a_chunks",
        4,
        byte_start=10,
        byte_end=20,
        scope="patient_context",
    ) == 1
    write_query, write_params = creator._driver.session_instance.calls[-1]
    assert "source: $source, chunk_id: $chunk_id, scope: $scope" in write_query
    assert write_params["source"] == "paper_a_chunks"
    assert write_params["scope"] == "patient_context"
    assert write_params["byte_start"] == 10
    assert write_params["tier"] == 1

    assert creator.purge_source("paper_a_chunks", "patient_context") == 2
    purge_query, purge_params = creator._driver.session_instance.calls[-1]
    assert "DELETE r" in purge_query
    assert "DELETE n" not in purge_query
    assert purge_params == {"source": "paper_a_chunks", "scope": "patient_context"}


def test_counts_are_returned_by_file_directory_and_builder(
    creator: GraphCreator, artifact_dir: Path, config: dict
) -> None:
    chunks_file = _write_chunks(artifact_dir)
    creator.extract_triplets = MagicMock(
        return_value=[
            {"head": "A", "relation": "TREATS", "tail": "B", "tier": 2},
            {"head": "A", "relation": "REDUCES", "tail": "C", "tier": 1},
        ]
    )
    creator.write_triplets = MagicMock(return_value=2)
    creator.purge_source = MagicMock(return_value=0)
    assert creator.process_chunks_file(chunks_file, force=True) == 2

    with patch(
        "scripts.build_knowledge_graph.GraphCreator"
    ) as creator_class:
        wrapped_creator = creator_class.return_value
        wrapped_creator.process_chunks_dir.return_value = 7
        builder = KnowledgeGraphBuilder(config)
        assert builder.run(artifact_dir, scope="patient_context", force=True) == 7
        wrapped_creator.process_chunks_dir.assert_called_once_with(
            artifact_dir, scope="patient_context", force=True
        )


def _labels(_content: str, pairs: list, _complete: object) -> list[str | None]:
    return [
        "TREATS" if "TREATS" in pair.allowed else None
        for pair in pairs
    ]


def test_typed_extractor_does_not_call_one_pass(
    creator: GraphCreator, artifact_dir: Path
) -> None:
    creator.extractor = "typed"
    chunks_file = _write_chunks(artifact_dir, "Metformin treats diabetes.")
    creator.extract_triplets = MagicMock(
        return_value=[{"head": "A", "relation": "TREATS", "tail": "B", "tier": 1}]
    )
    spans = [
        Span("Metformin", "Medication", 0, 9, 0.91),
        Span("diabetes", "Condition", 17, 25, 0.8),
    ]
    with (
        patch("src.processors.graph_creator.extract_spans", return_value=spans),
        patch("src.processors.graph_creator.classify_pairs", side_effect=_labels),
    ):
        assert creator.process_chunks_file(chunks_file, force=True) == 1

    creator.extract_triplets.assert_not_called()
    merge_calls = [
        call for call in creator._driver.session_instance.calls if "MERGE" in call[0]
    ]
    assert len(merge_calls) == 1
    query, params = merge_calls[0]
    assert "[r:TREATS" in query
    assert "r.tier = 1" in query
    assert "r.byte_start = $byte_start" in query
    assert params["head"] == "METFORMIN"
    assert params["tail"] == "DIABETES"
    assert params["byte_start"] == 3
    assert params["head_start"] == 0
    assert params["scope"] == "literature"
    assert params["head_type"] == "Medication"


def test_typed_writer_drops_verbs_outside_the_matrix(creator: GraphCreator) -> None:
    assert creator.write_typed_relation(
        head="DIABETES",
        head_type="Condition",
        head_score=0.5,
        tail="DENTIST",
        tail_type="Clinician",
        tail_score=0.5,
        relation="CHOOSING",
        source_file="sample_chunks",
        chunk_id=0,
        scope="literature",
        byte_start=0,
        byte_end=10,
        head_start=0,
        head_end=8,
        tail_start=9,
        tail_end=16,
    ) == 0
    assert creator._driver.session_instance.calls == []


def test_non_json_classifier_body_leaves_the_chunk_unprocessed(
    creator: GraphCreator, artifact_dir: Path
) -> None:
    creator.extractor = "typed"
    chunks_file = _write_chunks(artifact_dir, "Metformin treats diabetes.")
    creator.extract_triplets = MagicMock()
    spans = [
        Span("Metformin", "Medication", 0, 9, 0.91),
        Span("diabetes", "Condition", 17, 25, 0.8),
    ]
    with (
        patch("src.processors.graph_creator.extract_spans", return_value=spans),
        patch(
            "src.processors.graph_creator.requests.get",
            return_value=_model_list_response(["primary-model"]),
        ),
        patch(
            "src.processors.graph_creator.requests.post",
            return_value=_response("not json"),
        ) as post,
    ):
        assert creator.process_chunks_file(chunks_file, force=True) == 0

    creator.extract_triplets.assert_not_called()
    post.assert_called()
    manifest = json.loads((artifact_dir / ".kg_progress.json").read_text())
    document = manifest["documents"]["sample_chunks"]
    assert document["processed_chunks"] == []
    assert document["complete"] is False
    assert not any("MERGE" in query for query, _params in creator._driver.session_instance.calls)


def test_associated_with_is_one_edge_for_the_unordered_pair(
    creator: GraphCreator,
) -> None:
    shared = {
        "head_type": "Condition",
        "head_score": 0.9,
        "tail_type": "Condition",
        "tail_score": 0.4,
        "relation": "ASSOCIATED_WITH",
        "source_file": "sample_chunks",
        "scope": "literature",
        "byte_start": 0,
        "byte_end": 20,
    }
    assert creator.write_typed_relation(
        head="HEART ATTACK",
        tail="STROKE",
        chunk_id=0,
        head_start=0,
        head_end=12,
        tail_start=16,
        tail_end=22,
        **shared,
    ) == 1
    assert creator.write_typed_relation(
        head="STROKE",
        tail="HEART ATTACK",
        chunk_id=1,
        head_start=0,
        head_end=6,
        tail_start=10,
        tail_end=22,
        **shared,
    ) == 0
    merge_calls = [
        call for call in creator._driver.session_instance.calls if "MERGE" in call[0]
    ]
    assert len(merge_calls) == 1
    assert merge_calls[0][1]["head"] == "HEART ATTACK"
    assert merge_calls[0][1]["tail"] == "STROKE"


def test_diabetes_mellitus_merges_with_the_short_name() -> None:
    assert _normalize_entity("type 2 diabetes mellitus") == "TYPE2 DIABETES"
    assert _normalize_entity("TYPE2 DIABETES MELLITUS") == "TYPE2 DIABETES"
    assert _normalize_entity("TYPE 1") == "TYPE1"
    assert _normalize_entity("Type 1") == _normalize_entity("TYPE1")


def test_plural_fold_uses_names_from_earlier_chunks(
    creator: GraphCreator, artifact_dir: Path
) -> None:
    creator.extractor = "typed"
    chunks_file = artifact_dir / "sample_chunks.json"
    chunks_file.write_text(
        json.dumps(
            {
                "chunks": [
                    {"content": "medicine treats diabetes", "char_start": 0, "char_end": 24},
                    {"content": "medicines treat diabetes", "char_start": 25, "char_end": 49},
                ]
            }
        ),
        encoding="utf-8",
    )

    def spans_for(text: str) -> list[Span]:
        diabetes = text.index("diabetes")
        if text.startswith("medicines"):
            return [
                Span("medicines", "Medication", 0, 9, 0.6),
                Span("diabetes", "Condition", diabetes, diabetes + 8, 0.8),
            ]
        return [
            Span("medicine", "Medication", 0, 8, 0.9),
            Span("diabetes", "Condition", diabetes, diabetes + 8, 0.8),
        ]

    with (
        patch("src.processors.graph_creator.extract_spans", side_effect=spans_for),
        patch("src.processors.graph_creator.classify_pairs", side_effect=_labels),
    ):
        assert creator.process_chunks_file(chunks_file, force=True) == 2

    heads = [
        params["head"]
        for query, params in creator._driver.session_instance.calls
        if "MERGE" in query
    ]
    assert heads == ["MEDICINE", "MEDICINE"]
