"""Typed spans and the relations each type pair is allowed to take.

Entities come from an encoder. The relation model only chooses a label for
pairs that already survive this matrix, so a Condition cannot TREAT a Clinician.
"""

from __future__ import annotations

from dataclasses import dataclass

LABELS: tuple[str, ...] = (
    "Condition",
    "Medication",
    "Procedure",
    "Biomarker",
    "Symptom",
    "AnatomicalStructure",
    "Clinician",
    "LifestyleFactor",
    "DiagnosticTest",
)

# Bump when pairing rules change so a finished extract is not reused.
PIPELINE_VERSION = 4


def _directed(heads: tuple[str, ...], tails: tuple[str, ...]) -> frozenset[tuple[str, str]]:
    return frozenset((head, tail) for head in heads for tail in tails)


# Relation to the directed type pairs that may carry it.
# TREATS is not opened up to biomarkers, clinicians, or same-type pairs.
MATRIX: dict[str, frozenset[tuple[str, str]]] = {
    "ASSOCIATED_WITH": frozenset(
        {
            ("Biomarker", "Biomarker"),
            ("Condition", "Condition"),
            ("LifestyleFactor", "Biomarker"),
            ("Biomarker", "LifestyleFactor"),
            ("LifestyleFactor", "Condition"),
            ("Condition", "LifestyleFactor"),
            ("Condition", "Biomarker"),
            ("Biomarker", "Condition"),
            ("Condition", "Symptom"),
            ("Symptom", "Condition"),
            ("Symptom", "Biomarker"),
            ("Biomarker", "Symptom"),
        }
    ),
    "PREDICTS": frozenset(
        {
            ("Biomarker", "Biomarker"),
            ("Condition", "Condition"),
            ("LifestyleFactor", "Biomarker"),
            ("Biomarker", "Condition"),
        }
    ),
    "INCREASES": frozenset(
        {
            ("Biomarker", "Biomarker"),
            ("Condition", "Condition"),
            ("LifestyleFactor", "Biomarker"),
            ("Condition", "Biomarker"),
            ("LifestyleFactor", "Condition"),
            ("Medication", "Biomarker"),
            ("Symptom", "Biomarker"),
        }
    ),
    "REDUCES": frozenset(
        {
            ("Biomarker", "Biomarker"),
            ("Condition", "Condition"),
            ("LifestyleFactor", "Biomarker"),
            ("Medication", "Biomarker"),
            ("LifestyleFactor", "Condition"),
            ("Symptom", "Biomarker"),
        }
    ),
    "MEASURED_BY": _directed(
        ("Biomarker", "Condition"),
        ("Procedure", "DiagnosticTest"),
    ),
    "CAUSES": _directed(
        ("Condition", "Medication", "LifestyleFactor"),
        ("Condition", "Symptom", "Biomarker"),
    ),
    "TREATS": _directed(
        ("Medication", "Procedure", "LifestyleFactor"),
        ("Condition", "Symptom"),
    ),
    # Same domain as TREATS. A negation cue, not the model, decides which one is offered.
    "CONTRAINDICATED_FOR": _directed(
        ("Medication", "Procedure", "LifestyleFactor"),
        ("Condition", "Symptom"),
    ),
}


@dataclass(frozen=True)
class Span:
    text: str
    label: str
    start: int
    end: int
    score: float


@dataclass(frozen=True)
class Candidate:
    head: Span
    tail: Span
    allowed: tuple[str, ...]


def allowed_relations(head_type: str, tail_type: str) -> tuple[str, ...]:
    """Relations whose domain and range both contain this type pair."""
    return tuple(
        relation
        for relation, pairs in MATRIX.items()
        if (head_type, tail_type) in pairs
    )


def matrix_fingerprint() -> dict[str, list[str]]:
    """Stable matrix encoding for the extraction fingerprint."""
    return {
        relation: sorted(f"{head}->{tail}" for head, tail in pairs)
        for relation, pairs in MATRIX.items()
    }
