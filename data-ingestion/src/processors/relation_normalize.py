"""Attested plural fold for typed entity names.

Names still pass through the healthcare normalizer (TYPE 2 and TYPE2 agree,
and a trailing MELLITUS is dropped before the Neo4j merge).
A plural folds only when the singular is already an entity name or a whole
word in the chunk. The caller supplies names attested across the document.
"""

from __future__ import annotations

import re

_PROTECTED = {"DIABETES"}
_PAREN = re.compile(r"\([^)]*\)")
_SUBTYPE = re.compile(r"TYPE\d+|\d+")


def normalize(name: str) -> str:
    """Use the healthcare entity normalizer so TYPE 2 and TYPE2 agree."""
    from src.processors.graph_creator import _normalize_entity

    return _normalize_entity(name)


def surface_form(name: str) -> str:
    """Drop pronunciation guides and other parenthetical asides."""
    return normalize(_PAREN.sub(" ", name))


def subtype_signature(name: str) -> tuple[str, ...]:
    """Numbers and TYPE1 / TYPE2 markers that must never be folded together."""
    return tuple(_SUBTYPE.findall(name))


def _singularize(token: str) -> str:
    """Strip one trailing s. Disease names and digit tokens stay as written."""
    if any(character.isdigit() for character in token):
        return token
    if (
        token in _PROTECTED
        or len(token) < 5
        or token.endswith(("SS", "SIS", "ITIS"))
    ):
        return token
    if token.endswith("S"):
        return token[:-1]
    return token


def singular_candidate(name: str) -> str:
    """Fold only the last token, and never across a TYPE or number boundary."""
    tokens = name.split()
    if not tokens:
        return name
    last = _singularize(tokens[-1])
    if last == tokens[-1]:
        return name
    folded = " ".join([*tokens[:-1], last])
    if subtype_signature(name) != subtype_signature(folded):
        return name
    return folded


def _bounded(phrase: str, text: str) -> bool:
    if not phrase:
        return False
    return re.search(rf"(?<![A-Z0-9]){re.escape(phrase)}(?![A-Z0-9])", text) is not None


def grounding_text(chunk: str) -> str:
    """Chunk text with asides removed, in the same form as entity names."""
    return surface_form(chunk)


def fold_plurals(name: str, attested: set[str] | None = None, chunk: str = "") -> str:
    """Fold a plural only when the singular form is already attested.

    MEDICINES becomes MEDICINE when MEDICINE is another entity or a whole word
    in the chunk. CENTERS and DIETETICS stay put, because the shorter string is
    only a prefix of the plural.
    """
    candidate = singular_candidate(name)
    if candidate == name:
        return name
    if attested and candidate in attested:
        return candidate
    if chunk and (
        _bounded(candidate, grounding_text(chunk)) or _bounded(candidate, normalize(chunk))
    ):
        return candidate
    return name
