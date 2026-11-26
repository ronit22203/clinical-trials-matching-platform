"""
Agent configuration — flat Pydantic v2 models loaded from config/app.yaml.

Replaces the old multi-agent config_loader.py. Single agent, single tool (GraphRAG).
"""
from __future__ import annotations

import os
import re
from pathlib import Path
from typing import Any

import yaml
from pydantic import BaseModel, Field, field_validator, model_validator

_REPO_ROOT = Path(__file__).resolve().parents[2]
APP_CONFIG_PATH = _REPO_ROOT / "config" / "app.yaml"


# ---------------------------------------------------------------------------
# Pydantic models
# ---------------------------------------------------------------------------

class ModelParams(BaseModel):
    temperature: float = 0.1
    max_tokens: int = Field(default=1024, gt=0)
    top_p: float = 0.9
    frequency_penalty: float = 0.0
    presence_penalty: float = 0.0


class RetrievalTarget(BaseModel):
    """A named Qdrant collection and its matching Neo4j provenance scope."""

    name: str = Field(min_length=1)
    collection: str = Field(min_length=1)
    scope: str = Field(min_length=1)


class GraphRAGConfig(BaseModel):
    qdrant_url: str = "http://localhost:6333"
    collection: str = "medical_papers"
    embedding_model: str = "BAAI/bge-small-en-v1.5"
    model_cache_dir: str = "data/models"
    neo4j_uri: str = "bolt://localhost:7687"
    neo4j_username: str = "neo4j"
    neo4j_password: str = "password"
    scope: str = "literature"
    retrieval_targets: list[RetrievalTarget] = Field(default_factory=list)
    min_relevance_score: float = Field(default=0.35, ge=-1.0, le=1.0)
    limit: int = 3
    neo4j_limit: int = 10
    reranker_model: str | None = None
    retrieval_k: int | None = None
    cache_ttl: int = 300
    cache_maxsize: int = 128

    @field_validator("retrieval_targets")
    @classmethod
    def retrieval_targets_are_unique(
        cls,
        value: list[RetrievalTarget],
    ) -> list[RetrievalTarget]:
        names = [target.name for target in value]
        if len(names) != len(set(names)):
            raise ValueError("retrieval target names must be unique")
        pairs = [(target.collection, target.scope) for target in value]
        if len(pairs) != len(set(pairs)):
            raise ValueError("retrieval collection/scope pairs must be unique")
        return value


class AgentConfig(BaseModel):
    model: str = "lmstudio/qwen3-8b"
    fallback_model: str | None = None
    health_check_timeout_seconds: float = Field(default=2.0, gt=0.0, le=30.0)
    context_window_tokens: int = Field(default=4096, gt=0)
    prompt_safety_margin_tokens: int = Field(default=256, ge=0)
    system_prompt: str = (
        "You are a clinical research assistant. "
        "Answer ONLY using the evidence retrieved from the knowledge base. "
        "Do not use parametric memory when evidence is available."
    )
    model_params: ModelParams = Field(default_factory=ModelParams)
    graphrag: GraphRAGConfig = Field(default_factory=GraphRAGConfig)

    @model_validator(mode="after")
    def synthesis_budget_fits_context(self) -> AgentConfig:
        reserved = (
            self.model_params.max_tokens + self.prompt_safety_margin_tokens
        )
        if reserved >= self.context_window_tokens:
            raise ValueError(
                "model_params.max_tokens + prompt_safety_margin_tokens must be "
                "smaller than context_window_tokens"
            )
        return self

    @field_validator("model")
    @classmethod
    def primary_model_has_provider_and_name(cls, value: str) -> str:
        return cls._validate_model_identifier(value, field_name="model")

    @field_validator("fallback_model")
    @classmethod
    def fallback_model_has_provider_and_name(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return cls._validate_model_identifier(value, field_name="fallback_model")

    @staticmethod
    def _validate_model_identifier(value: str, *, field_name: str) -> str:
        normalized = value.strip()
        provider, separator, model_name = normalized.partition("/")
        if not provider or not separator or not model_name.strip():
            raise ValueError(
                f"{field_name} must use the provider/model-name format; "
                "set the corresponding environment variable before startup."
            )
        return normalized


# ---------------------------------------------------------------------------
# Loader
# ---------------------------------------------------------------------------

def _parse_env_value(value: str) -> str:
    """Parse a .env value: keep quoted strings intact, drop unquoted inline comments."""
    value = value.strip()
    if not value:
        return ""
    if value[0] in {"'", '"'}:
        quote = value[0]
        end = value.find(quote, 1)
        if end != -1:
            return value[1:end]
        return value.strip(quote)
    if " #" in value:
        value = value.split(" #", 1)[0]
    return value.strip()


def _load_dotenv() -> None:
    env_file = _REPO_ROOT / ".env.local"
    if not env_file.exists():
        return
    with open(env_file) as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, _, value = line.partition("=")
            key = key.strip()
            value = _parse_env_value(value)
            if key and key not in os.environ:
                os.environ[key] = value


def _resolve_env_token(token: str) -> str:
    """Resolve ``NAME`` or ``NAME:-default``. An empty value uses the default."""
    if ":-" in token:
        name, default = token.split(":-", 1)
        value = os.environ.get(name.strip())
        if value is None or not value.strip():
            return default
        return value
    return os.environ.get(token, "")


def _expand_env_vars(obj: Any) -> Any:
    """Recursively resolve ${VAR} and ${VAR:-default} patterns in config values."""
    if isinstance(obj, str):
        return re.sub(
            r"\$\{([^}]+)\}",
            lambda match: _resolve_env_token(match.group(1)),
            obj,
        )
    if isinstance(obj, dict):
        return {k: _expand_env_vars(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [_expand_env_vars(item) for item in obj]
    return obj


def _demo_retrieval_targets(targets: list[RetrievalTarget]) -> list[RetrievalTarget]:
    """Keep only names listed in DEMO_RETRIEVAL_TARGETS, when that variable is set."""
    raw = os.environ.get("DEMO_RETRIEVAL_TARGETS", "").strip()
    if not raw:
        return targets
    allowed = {part.strip() for part in raw.split(",") if part.strip()}
    known = {target.name for target in targets}
    missing = allowed - known
    if missing:
        raise ValueError(
            "DEMO_RETRIEVAL_TARGETS names are not configured: "
            + ", ".join(sorted(missing))
        )
    filtered = [target for target in targets if target.name in allowed]
    if not filtered:
        raise ValueError("DEMO_RETRIEVAL_TARGETS removed every retrieval target.")
    return filtered


def load_config(path: Path | None = None) -> AgentConfig:
    """Load AgentConfig from the app.yaml agentic_reasoning section."""
    _load_dotenv()
    config_path = path or APP_CONFIG_PATH
    with open(config_path) as f:
        raw = yaml.safe_load(f) or {}
    raw = _expand_env_vars(raw)

    ar = raw.get("agentic_reasoning", {})
    agent_section = ar.get("agent", {})
    graphrag_section = ar.get("graphrag", {})

    model_params_data = agent_section.get("model_params", {})
    graphrag_data = graphrag_section.get("config", graphrag_section)
    health_timeout = agent_section.get("health_check_timeout_seconds", 2.0)
    health_override = os.environ.get("LLM_HEALTH_TIMEOUT", "").strip()
    if health_override:
        health_timeout = float(health_override)
    graphrag = GraphRAGConfig(**graphrag_data) if graphrag_data else GraphRAGConfig()
    graphrag = graphrag.model_copy(
        update={"retrieval_targets": _demo_retrieval_targets(graphrag.retrieval_targets)}
    )

    return AgentConfig(
        model=agent_section.get("model", ar.get("defaults", {}).get("model", "lmstudio/qwen3-8b")),
        fallback_model=agent_section.get("fallback_model"),
        health_check_timeout_seconds=health_timeout,
        context_window_tokens=agent_section.get("context_window_tokens", 4096),
        prompt_safety_margin_tokens=agent_section.get(
            "prompt_safety_margin_tokens",
            256,
        ),
        system_prompt=agent_section.get("system_prompt", AgentConfig.model_fields["system_prompt"].default),
        model_params=ModelParams(**model_params_data) if model_params_data else ModelParams(),
        graphrag=graphrag,
    )
