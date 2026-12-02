"""
Tests for the two-phase Agent pipeline.

GraphRAG is mocked so these tests run without Qdrant/Neo4j/LLM.
The key invariant: Phase 1 (GraphRAG) is ALWAYS called before the LLM.
"""
from __future__ import annotations

import json
import copy
from typing import Any
from unittest.mock import MagicMock, patch

import httpx
from openai import APIError
import pytest
from pydantic import ValidationError

from src.agent import (
    Agent,
    LLMUnavailableError,
    SynthesisInputTooLargeError,
    _citation_was_cut,
    _estimate_message_tokens,
    _format_evidence,
    _NO_EVIDENCE_RESPONSE,
    _strip_reasoning_block,
    booklet_page,
)
from src.config import AgentConfig, GraphRAGConfig, ModelParams
from src.llm_factory import LLMEndpoint, LLMHealth


# ---------------------------------------------------------------------------
# Fixtures
# ---------------------------------------------------------------------------

EVIDENCE_WITH_RESULTS: dict[str, Any] = {
    "found": True,
    "source": "graphrag",
    "query": "GLP-1 agonists",
    "keywords": ["GLP-1", "agonists"],
    "vector_results": [
        {
            "score": 0.87,
            "content": "GLP-1 receptor agonists reduce HbA1c by ~1.5%.",
            "source": "paper_001.pdf",
            "chunk_id": "chunk_1",
            "chunk_index": 0,
        }
    ],
    "graph_facts": ["GLP-1 --[TREATS]--> Type2Diabetes"],
}

EVIDENCE_NO_RESULTS: dict[str, Any] = {
    "found": False,
    "source": "graphrag",
    "query": "unknown drug",
    "keywords": [],
    "vector_results": [],
    "graph_facts": [],
}


def _make_agent(evidence: dict[str, Any]) -> Agent:
    """Create an Agent with GraphRAG and LLM mocked."""
    config = AgentConfig(
        model="lmstudio/test-model",
        system_prompt="Test system prompt.",
        model_params=ModelParams(temperature=0.1, max_tokens=256),
        graphrag=GraphRAGConfig(
            qdrant_url="http://localhost:6333",
            collection="test",
            embedding_model="test-embed",
            neo4j_uri="bolt://localhost:7687",
            neo4j_username="neo4j",
            neo4j_password="password",
        ),
    )
    agent = Agent.__new__(Agent)
    agent.config = config

    # Mock GraphRAG
    mock_graphrag = MagicMock()
    mock_graphrag.cached_execute.return_value = evidence
    agent.graphrag = mock_graphrag

    # Mock LLM
    mock_llm = MagicMock()
    mock_response = MagicMock()
    mock_response.content = "Synthesized answer from evidence."
    mock_llm.invoke.return_value = mock_response
    mock_llm.stream.return_value = iter([mock_response])
    agent.llm = mock_llm
    agent.fallback_llm = None
    agent._select_synthesis_llm = MagicMock(return_value=(mock_llm, config.model, False))

    return agent


def _health(model: str, available: bool, detail: str | None = None) -> LLMHealth:
    provider, _, model_name = model.partition("/")
    return LLMHealth(
        endpoint=LLMEndpoint(
            provider=provider,
            model_name=model_name,
            base_url="http://localhost:1234/v1",
        ),
        available=available,
        detail=detail,
    )


def _api_error(message: str) -> APIError:
    return APIError(
        message,
        request=httpx.Request("POST", "http://localhost:1234/v1/chat/completions"),
        body=None,
    )


def _make_failover_agent() -> Agent:
    config = AgentConfig(
        model="sglang/primary-model",
        fallback_model="lmstudio/fallback-model",
        system_prompt="Test system prompt.",
    )
    agent = Agent.__new__(Agent)
    agent.config = config
    agent.llm = MagicMock()
    agent.fallback_llm = MagicMock()
    return agent


# ---------------------------------------------------------------------------
# Phase 1: GraphRAG always called
# ---------------------------------------------------------------------------

class TestPhase1Enforcement:
    def test_graphrag_called_on_run(self):
        agent = _make_agent(EVIDENCE_WITH_RESULTS)
        agent.run("test query")
        agent.graphrag.cached_execute.assert_called_once_with("test query")

    def test_graphrag_called_on_stream(self):
        agent = _make_agent(EVIDENCE_WITH_RESULTS)
        list(agent.stream("test query"))
        agent.graphrag.cached_execute.assert_called_once_with("test query")

    def test_graphrag_called_before_llm(self):
        """Verify GraphRAG executes and LLM is invoked after — call order check."""
        call_order = []
        agent = _make_agent(EVIDENCE_WITH_RESULTS)
        agent.graphrag.cached_execute.side_effect = lambda q: (call_order.append("graphrag"), EVIDENCE_WITH_RESULTS)[1]
        agent.llm.invoke.side_effect = lambda msgs: (call_order.append("llm"), MagicMock(content="ok"))[1]

        agent.run("query")
        assert call_order == ["graphrag", "llm"], f"Expected graphrag → llm, got {call_order}"


# ---------------------------------------------------------------------------
# Phase 2: Grounded synthesis
# ---------------------------------------------------------------------------

class TestPhase2Synthesis:
    def test_synthesis_contains_evidence_context(self):
        """The messages sent to the LLM must include evidence content."""
        agent = _make_agent(EVIDENCE_WITH_RESULTS)
        captured_messages = []

        def capture_invoke(messages):
            captured_messages.extend(messages)
            return MagicMock(content="answer")

        agent.llm.invoke.side_effect = capture_invoke
        agent.run("GLP-1 agonists")

        human_content = captured_messages[-1].content
        assert "[EVIDENCE]" in human_content
        assert "GLP-1 receptor agonists" in human_content

    def test_llm_not_called_when_no_evidence(self):
        """When GraphRAG returns found=False, the LLM must NOT be invoked."""
        agent = _make_agent(EVIDENCE_NO_RESULTS)
        result = agent.run("unknown drug")
        agent.llm.invoke.assert_not_called()
        assert result.synthesis == _NO_EVIDENCE_RESPONSE

    def test_no_evidence_stream(self):
        agent = _make_agent(EVIDENCE_NO_RESULTS)
        tokens = list(agent.stream("unknown drug"))
        agent.llm.stream.assert_not_called()
        assert "".join(tokens) == _NO_EVIDENCE_RESPONSE

    def test_prepare_stream_rejects_empty_evidence(self):
        agent = _make_agent(EVIDENCE_NO_RESULTS)

        with pytest.raises(ValueError, match="without retrieved evidence"):
            agent.prepare_synthesis_stream("unknown drug", EVIDENCE_NO_RESULTS)

    def test_stream_suppresses_chunked_reasoning_block(self):
        agent = _make_agent(EVIDENCE_WITH_RESULTS)
        agent.llm.stream.return_value = iter(
            [
                MagicMock(content="<thi"),
                MagicMock(content="nk>private reasoning"),
                MagicMock(content="</think>"),
                MagicMock(content="\n\n"),
                MagicMock(content="Grounded"),
                MagicMock(content=" answer"),
            ]
        )

        prepared = agent.prepare_synthesis_stream("query", EVIDENCE_WITH_RESULTS)
        visible = "".join(
            event.text for event in prepared.events if event.type == "token"
        )

        assert visible == "Grounded answer"
        assert "private reasoning" not in visible

    def test_stream_continues_a_cut_citation(self):
        agent = _make_agent(EVIDENCE_WITH_RESULTS)
        agent.llm.stream.side_effect = [
            iter([MagicMock(content="Each visit [chunk ")]),
            iter([MagicMock(content="id=32].")]),
        ]

        prepared = agent.prepare_synthesis_stream("query", EVIDENCE_WITH_RESULTS)
        visible = "".join(
            event.text for event in prepared.events if event.type == "token"
        )

        assert visible == "Each visit [chunk id=32]."
        assert agent.llm.stream.call_count == 2
        assert not _citation_was_cut(visible)

    def test_non_streaming_synthesis_suppresses_reasoning_block(self):
        agent = _make_agent(EVIDENCE_WITH_RESULTS)
        agent.llm.invoke.return_value = MagicMock(
            content="<think>private reasoning</think>\n\nGrounded answer"
        )

        result = agent.synthesize("query", EVIDENCE_WITH_RESULTS)

        assert result.text == "Grounded answer"

    def test_oversized_evidence_is_bounded_without_mutating_retrieval(self):
        evidence = copy.deepcopy(EVIDENCE_WITH_RESULTS)
        evidence["vector_results"] = [
            {
                "score": 0.99,
                "content": "highest-ranked " * 600,
                "source": "top.pdf",
                "chunk_id": "top-chunk",
            },
            {
                "score": 0.80,
                "content": "lower-ranked " * 600,
                "source": "lower.pdf",
                "chunk_id": "lower-chunk",
            },
        ]
        original = copy.deepcopy(evidence)
        agent = _make_agent(evidence)
        agent.config = AgentConfig(
            model="lmstudio/test-model",
            system_prompt="Use only supplied evidence.",
            context_window_tokens=512,
            prompt_safety_margin_tokens=64,
            model_params=ModelParams(max_tokens=128),
        )

        messages = agent._build_messages("extract dosage", evidence)
        prompt_budget = 512 - 128 - 64
        estimated = _estimate_message_tokens(
            str(messages[0].content),
            str(messages[1].content),
        )

        assert estimated <= prompt_budget
        assert "top.pdf" in messages[1].content
        assert "top-chunk" in messages[1].content
        assert "content truncated" in messages[1].content
        assert "lower.pdf" not in messages[1].content
        assert evidence == original

    def test_graph_facts_are_bounded_with_omission_metadata(self):
        evidence = copy.deepcopy(EVIDENCE_WITH_RESULTS)
        evidence["vector_results"] = []
        evidence["graph_facts"] = [
            f"DRUG{i} --[TREATS]--> CONDITION{i}" for i in range(200)
        ]
        agent = _make_agent(evidence)
        agent.config = AgentConfig(
            model="lmstudio/test-model",
            system_prompt="Use only supplied evidence.",
            context_window_tokens=512,
            prompt_safety_margin_tokens=64,
            model_params=ModelParams(max_tokens=128),
        )

        messages = agent._build_messages("summarize graph", evidence)

        assert "Knowledge graph facts:" in messages[1].content
        assert "graph fact(s) omitted" in messages[1].content
        assert _estimate_message_tokens(
            str(messages[0].content),
            str(messages[1].content),
        ) <= 320

    def test_fixed_prompt_overflow_is_rejected_before_llm_selection(self):
        agent = _make_agent(EVIDENCE_WITH_RESULTS)
        agent.config = AgentConfig(
            model="lmstudio/test-model",
            system_prompt="Use only supplied evidence.",
            context_window_tokens=128,
            prompt_safety_margin_tokens=16,
            model_params=ModelParams(max_tokens=32),
        )

        with pytest.raises(
            SynthesisInputTooLargeError,
            match="system prompt and query exceed",
        ):
            agent.prepare_synthesis_stream("q" * 1000, EVIDENCE_WITH_RESULTS)

        agent._select_synthesis_llm.assert_not_called()

    def test_prompt_with_only_omission_metadata_is_rejected(self):
        evidence = copy.deepcopy(EVIDENCE_WITH_RESULTS)
        evidence["vector_results"][0]["content"] = "evidence " * 100
        evidence["graph_facts"] = []
        agent = _make_agent(evidence)
        agent.config = AgentConfig(
            model="lmstudio/test-model",
            system_prompt="Use only supplied evidence.",
            context_window_tokens=160,
            prompt_safety_margin_tokens=16,
            model_params=ModelParams(max_tokens=32),
        )

        with pytest.raises(
            SynthesisInputTooLargeError,
            match="insufficient context capacity",
        ):
            agent.prepare_synthesis_stream("q" * 180, evidence)

        agent._select_synthesis_llm.assert_not_called()

    def test_config_rejects_output_reservation_that_consumes_context(self):
        with pytest.raises(ValidationError, match="must be smaller"):
            AgentConfig(
                model="lmstudio/test-model",
                context_window_tokens=4096,
                prompt_safety_margin_tokens=256,
                model_params=ModelParams(max_tokens=4096),
            )


class TestSynthesisFailover:
    def test_uses_fallback_after_primary_health_check_fails(self):
        agent = _make_failover_agent()
        agent.fallback_llm.invoke.return_value = MagicMock(content="Fallback answer.")

        with patch(
            "src.agent.check_llm_health",
            side_effect=[
                _health(agent.config.model, False, "connection refused"),
                _health(agent.config.fallback_model or "", True),
            ],
        ):
            result = agent.synthesize("query", EVIDENCE_WITH_RESULTS)

        agent.llm.invoke.assert_not_called()
        agent.fallback_llm.invoke.assert_called_once()
        assert result.text == "Fallback answer."
        assert result.model == "lmstudio/fallback-model"
        assert result.fallback_used is True

    def test_raises_when_primary_and_fallback_are_unavailable(self):
        agent = _make_failover_agent()

        with patch(
            "src.agent.check_llm_health",
            side_effect=[
                _health(agent.config.model, False, "connection refused"),
                _health(agent.config.fallback_model or "", False, "connection refused"),
            ],
        ), pytest.raises(LLMUnavailableError, match="Synthesis is unavailable"):
            agent.synthesize("query", EVIDENCE_WITH_RESULTS)

    def test_stream_switches_to_fallback_before_first_token(self):
        agent = _make_failover_agent()
        agent.llm.stream.side_effect = ConnectionError("primary disconnected")
        agent.fallback_llm.stream.return_value = iter(
            [MagicMock(content="Fallback"), MagicMock(content=" answer")]
        )

        with patch(
            "src.agent.check_llm_health",
            side_effect=[
                _health(agent.config.model, True),
                _health(agent.config.fallback_model or "", True),
            ],
        ):
            prepared = agent.prepare_synthesis_stream("query", EVIDENCE_WITH_RESULTS)
            events = list(prepared.events)

        assert prepared.model == "sglang/primary-model"
        assert events[0].type == "meta"
        assert events[0].model == "lmstudio/fallback-model"
        assert events[0].fallback_used is True
        assert "".join(event.text for event in events if event.type == "token") == "Fallback answer"

    def test_stream_does_not_restart_after_partial_output(self):
        agent = _make_failover_agent()

        def failing_stream():
            yield MagicMock(content="Partial")
            raise ConnectionError("primary disconnected")

        agent.llm.stream.return_value = failing_stream()

        with patch(
            "src.agent.check_llm_health",
            return_value=_health(agent.config.model, True),
        ):
            prepared = agent.prepare_synthesis_stream("query", EVIDENCE_WITH_RESULTS)
            events = prepared.events
            assert next(events).text == "Partial"
            with pytest.raises(LLMUnavailableError, match="stream failed"):
                next(events)

        agent.fallback_llm.stream.assert_not_called()

    def test_generic_openai_api_error_is_normalized_for_streaming(self):
        agent = _make_agent(EVIDENCE_WITH_RESULTS)
        agent.llm.stream.side_effect = _api_error("context overflow")

        prepared = agent.prepare_synthesis_stream("query", EVIDENCE_WITH_RESULTS)

        with pytest.raises(LLMUnavailableError, match="APIError: context overflow"):
            list(prepared.events)

    def test_generic_openai_api_error_is_normalized_for_blocking(self):
        agent = _make_agent(EVIDENCE_WITH_RESULTS)
        agent.llm.invoke.side_effect = _api_error("context overflow")

        with pytest.raises(LLMUnavailableError, match="APIError: context overflow"):
            agent.synthesize("query", EVIDENCE_WITH_RESULTS)

    def test_primary_and_fallback_receive_identical_bounded_messages(self):
        agent = _make_failover_agent()
        evidence = copy.deepcopy(EVIDENCE_WITH_RESULTS)
        evidence["vector_results"][0]["content"] = "clinical evidence " * 2000
        agent.llm.stream.side_effect = _api_error("primary unavailable")
        agent.fallback_llm.stream.return_value = iter(
            [MagicMock(content="Fallback answer")]
        )

        with patch(
            "src.agent.check_llm_health",
            side_effect=[
                _health(agent.config.model, True),
                _health(agent.config.fallback_model or "", True),
            ],
        ):
            prepared = agent.prepare_synthesis_stream("query", evidence)
            list(prepared.events)

        primary_messages = agent.llm.stream.call_args.args[0]
        fallback_messages = agent.fallback_llm.stream.call_args.args[0]
        assert primary_messages is fallback_messages
        assert _estimate_message_tokens(
            str(primary_messages[0].content),
            str(primary_messages[1].content),
        ) <= (
            agent.config.context_window_tokens
            - agent.config.model_params.max_tokens
            - agent.config.prompt_safety_margin_tokens
        )


# ---------------------------------------------------------------------------
# RunResult
# ---------------------------------------------------------------------------

class TestRunResult:
    def test_found_flag_reflects_evidence(self):
        agent = _make_agent(EVIDENCE_WITH_RESULTS)
        result = agent.run("query")
        assert result.found is True

    def test_not_found_flag(self):
        agent = _make_agent(EVIDENCE_NO_RESULTS)
        result = agent.run("query")
        assert result.found is False

    def test_latency_ms_positive(self):
        agent = _make_agent(EVIDENCE_WITH_RESULTS)
        result = agent.run("query")
        assert result.latency_ms > 0

    def test_run_json_serialisable(self):
        agent = _make_agent(EVIDENCE_WITH_RESULTS)
        data = agent.run_json("query")
        json.dumps(data)  # must not raise
        assert "synthesis" in data
        assert "evidence" in data
        assert "found" in data


# ---------------------------------------------------------------------------
# _format_evidence helper
# ---------------------------------------------------------------------------

class TestFormatEvidence:
    def test_formats_vector_results(self):
        text = _format_evidence(EVIDENCE_WITH_RESULTS)
        assert "paper_001.pdf" in text
        assert "GLP-1 receptor agonists" in text

    def test_formats_graph_facts(self):
        text = _format_evidence(EVIDENCE_WITH_RESULTS)
        assert "GLP-1 --[TREATS]--> Type2Diabetes" in text

    def test_empty_evidence_returns_no_evidence_string(self):
        text = _format_evidence(EVIDENCE_NO_RESULTS)
        assert "No evidence" in text

    def test_booklet_page_is_the_printed_page_not_the_file_page(self):
        source = "NIDDK-4-Steps-Manage-Your-Diabetes.pdf"
        assert booklet_page(source, 9) == 7
        assert booklet_page(source, 16) == 14
        assert booklet_page(source, 17) == 15
        assert booklet_page(source, 1) is None
        assert booklet_page("other.pdf", 16) is None
        evidence = {
            "found": True,
            "vector_results": [
                {
                    "score": 0.8,
                    "content": "Pneumonia shot",
                    "source": source,
                    "chunk_id": 40,
                    "page_number": 16,
                }
            ],
            "graph_facts": [],
        }
        text = _format_evidence(evidence)
        assert "chunk_id=40" in text
        assert "pdf_page=16" in text
        assert "booklet_page=14" in text

    def test_strip_reasoning_block_preserves_plain_answer(self):
        assert _strip_reasoning_block("Grounded answer") == "Grounded answer"
