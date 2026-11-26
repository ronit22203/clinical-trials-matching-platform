"""Environment overrides for the hosted demo."""

from pathlib import Path

import pytest

from src.config import _expand_env_vars, load_config


def test_unset_model_keeps_the_ollama_default(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("LLM_MODEL", raising=False)

    assert _expand_env_vars("${LLM_MODEL:-ollama/medgemma:4b}") == "ollama/medgemma:4b"


def test_empty_model_keeps_the_default(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("LLM_MODEL", "   ")

    assert _expand_env_vars("${LLM_MODEL:-ollama/medgemma:4b}") == "ollama/medgemma:4b"


def test_model_override_replaces_the_default(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("LLM_MODEL", "sglang/qwen3-8b")
    monkeypatch.setenv("LLM_FALLBACK_MODEL", "sglang/qwen3-8b")
    monkeypatch.delenv("DEMO_RETRIEVAL_TARGETS", raising=False)

    config = load_config()

    assert config.model == "sglang/qwen3-8b"
    assert config.fallback_model == "sglang/qwen3-8b"


def test_health_timeout_override(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("LLM_MODEL", "ollama/medgemma:4b")
    monkeypatch.setenv("LLM_FALLBACK_MODEL", "ollama/medgemma:4b")
    monkeypatch.setenv("LLM_HEALTH_TIMEOUT", "15")
    monkeypatch.setenv("DEMO_RETRIEVAL_TARGETS", "")

    assert load_config().health_check_timeout_seconds == 15


def test_demo_retrieval_keeps_literature_only(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("LLM_MODEL", "ollama/medgemma:4b")
    monkeypatch.setenv("LLM_FALLBACK_MODEL", "ollama/medgemma:4b")
    monkeypatch.setenv("DEMO_RETRIEVAL_TARGETS", "literature")

    targets = load_config().graphrag.retrieval_targets

    assert [target.name for target in targets] == ["literature"]
    assert targets[0].collection == "medical_papers"
    assert targets[0].scope == "literature"


def test_unknown_demo_retrieval_target_fails(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("LLM_MODEL", "ollama/medgemma:4b")
    monkeypatch.setenv("LLM_FALLBACK_MODEL", "ollama/medgemma:4b")
    monkeypatch.setenv("DEMO_RETRIEVAL_TARGETS", "not-a-target")

    with pytest.raises(ValueError, match="not configured"):
        load_config()


def test_load_config_accepts_an_explicit_path(
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
) -> None:
    monkeypatch.setenv("DEMO_RETRIEVAL_TARGETS", "")
    monkeypatch.setenv("LLM_MODEL", "")
    path = tmp_path / "app.yaml"
    path.write_text(
        """
agentic_reasoning:
  agent:
    model: ${LLM_MODEL:-ollama/medgemma:4b}
    fallback_model: ollama/medgemma:4b
  graphrag:
    config:
      retrieval_targets:
        - name: literature
          collection: medical_papers
          scope: literature
""",
        encoding="utf-8",
    )
    config = load_config(path)

    assert config.model == "ollama/medgemma:4b"
    assert config.graphrag.retrieval_targets[0].collection == "medical_papers"
