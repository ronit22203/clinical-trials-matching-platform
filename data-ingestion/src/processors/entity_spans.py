"""Stage 1. Typed, character-anchored spans from GLiNER-BioMed."""

from __future__ import annotations

import os
import re

from src.processors.relation_schema import LABELS, Span

# Parenthetical syllable guides: (A-one-C), (jest-TAY-shun-al), (HEP-uh-TY-tiss).
# Abbreviations such as (BP) and aliases such as (glucose) have no internal hyphen.
_PRONUNCIATION = re.compile(r"\((?:[A-Za-z]+-){1,}[A-Za-z]+\)")
_CONDITION_NAME = re.compile(
    r"^(?:heart attacks?|strokes?|heart disease|kidney disease|nerve damage)$",
    re.IGNORECASE,
)
# "long and active life" is the goal of the booklet, not a lifestyle factor.
_OUTCOME_WORD = {
    "long",
    "active",
    "life",
    "lives",
    "living",
    "live",
    "healthy",
    "good",
    "better",
    "well",
    "future",
    "today",
    "feel",
    "feeling",
}
_OUTCOME_ANCHOR = {"life", "lives", "living", "live", "feel", "feeling"}

_DEFAULT_MODEL_ID = "Ihor/gliner-biomed-base-v1.0"
_configured_model = _DEFAULT_MODEL_ID
_configured_threshold = 0.5
_configured_device = "cpu"
_model = None
_loaded_key: tuple[str, str] | None = None


def configure_encoder(
    model: str | None = None,
    threshold: float | None = None,
    device: str | None = None,
) -> None:
    """Apply knowledge_graph encoder settings. Environment variables still win."""
    global _configured_model, _configured_threshold, _configured_device
    if model:
        _configured_model = model
    if threshold is not None:
        _configured_threshold = float(threshold)
    if device:
        _configured_device = device


def model_id() -> str:
    return os.environ.get("GLINER_MODEL") or _configured_model


def threshold() -> float:
    raw = os.environ.get("GLINER_THRESHOLD")
    if raw:
        return float(raw)
    return _configured_threshold


def device() -> str:
    return os.environ.get("GLINER_DEVICE") or _configured_device


def _load():
    """Load the encoder once. Base is about 800 MB and runs on CPU by default."""
    global _model, _loaded_key
    key = (model_id(), device())
    if _model is not None and _loaded_key == key:
        return _model
    from gliner import GLiNER

    loaded = GLiNER.from_pretrained(key[0])
    if hasattr(loaded, "to"):
        loaded = loaded.to(key[1])
    _model = loaded
    _loaded_key = key
    return _model


def is_outcome_phrase(surface: str) -> bool:
    """True for a life-goal phrase such as 'long and active life'."""
    tokens = [token.casefold() for token in re.findall(r"[A-Za-z]+", surface)]
    content = [token for token in tokens if token not in {"and", "a", "an", "the", "to", "of", "your"}]
    if not content or not any(token in _OUTCOME_ANCHOR for token in content):
        return False
    return all(token in _OUTCOME_WORD for token in content)


def refine_label(surface: str, label: str) -> str:
    """Heart attack and stroke are conditions even when the encoder says symptom."""
    if label == "Symptom" and _CONDITION_NAME.match(re.sub(r"\s+", " ", surface).strip()):
        return "Condition"
    return label


def _canonical_label(label: str) -> str | None:
    folded = {name.casefold(): name for name in LABELS}
    return folded.get(label.casefold().strip())


def mask_pronunciations(text: str) -> tuple[str, list[tuple[int, int]]]:
    """Blank hyphenated pronunciation glosses without moving any other character."""
    glosses = [match.span() for match in _PRONUNCIATION.finditer(text)]

    def _blank(match: re.Match[str]) -> str:
        return " " * (match.end() - match.start())

    return _PRONUNCIATION.sub(_blank, text), glosses


def gloss_free_surface(
    text: str, start: int, end: int, glosses: list[tuple[int, int]]
) -> tuple[int, int, str] | None:
    """Drop a span that is only a gloss. Strip a gloss that sits inside a longer name."""
    if not (0 <= start < end <= len(text)):
        return None
    overlapping = [(left, right) for left, right in glosses if left < end and start < right]
    if not overlapping:
        raw = text[start:end]
        if not raw.strip():
            return None
        lead = len(raw) - len(raw.lstrip())
        trail = len(raw) - len(raw.rstrip())
        return start + lead, end - trail, raw.strip()

    kept: list[str] = []
    first: int | None = None
    last = start
    for index in range(start, end):
        if any(left <= index < right for left, right in overlapping):
            continue
        character = text[index]
        if character.isspace():
            if kept and not kept[-1].isspace():
                kept.append(" ")
            continue
        if first is None:
            first = index
        last = index + 1
        kept.append(character)
    surface = "".join(kept).strip()
    if first is None or not surface:
        return None
    return first, last, surface


def extract_spans(text: str) -> list[Span]:
    """Return non-overlapping spans. Pronunciation glosses are blanked before NER."""
    if not text.strip():
        return []
    masked, glosses = mask_pronunciations(text)
    raw = _load().predict_entities(masked, list(LABELS), flat_ner=True, threshold=threshold())
    found: list[Span] = []
    for item in raw:
        label = _canonical_label(str(item.get("label", "")))
        if label is None:
            continue
        cleaned = gloss_free_surface(text, int(item["start"]), int(item["end"]), glosses)
        if cleaned is None:
            continue
        start, end, surface = cleaned
        surface = re.sub(r"\s+", " ", surface).strip()
        if not surface or is_outcome_phrase(surface):
            continue
        found.append(
            Span(
                text=surface,
                label=refine_label(surface, label),
                start=start,
                end=end,
                score=float(item.get("score", 0.0)),
            )
        )
    return _resolve_overlaps(found)


def _resolve_overlaps(spans: list[Span]) -> list[Span]:
    ranked = sorted(spans, key=lambda span: (-span.score, span.start, span.start - span.end))
    kept: list[Span] = []
    for span in ranked:
        if any(span.start < other.end and other.start < span.end for other in kept):
            continue
        kept.append(span)
    return sorted(kept, key=lambda span: (span.start, span.end))
