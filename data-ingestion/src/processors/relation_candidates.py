"""Build directed pairs inside a clause or the next clause, then apply the matrix.

A newline that only wraps a sentence is not a boundary. Bullet lines are.
CAUSES and TREATS stay in the allowed set only when that span states them.
A negation between the two names, or in the lead-in of that same clause, drops
TREATS and offers CONTRAINDICATED_FOR instead.
"""

from __future__ import annotations

import re

from src.processors.entity_spans import is_outcome_phrase
from src.processors.relation_schema import Candidate, Span, allowed_relations

_GOVERNS = re.compile(
    r"\b(?:such as|including|caused by|for example)\b",
    re.IGNORECASE,
)
_SEPARATE_CONJUNCT = re.compile(r"^\s*,\s+and\s+(?:how|what|why|when|where)\b", re.IGNORECASE)

_WINDOW_CHARS = 400
_MAX_CLAUSE_ENTITIES = 8
_BULLET = "•"

_CAUSAL = re.compile(
    r"\b(?:causes?|caused|causing|leads?\s+to|leading\s+to|results?\s+in|resulting\s+in|complications?\s+of)\b",
    re.IGNORECASE,
)
_THERAPEUTIC = re.compile(
    r"\b(?:treats?|treated|treating|treatments?|therap(?:y|ies)|therapeutic|prescrib(?:e|ed|ing|es)|prescriptions?)\b",
    re.IGNORECASE,
)
# "take insulin" and "take pills or insulin". "insulin to take the sugar" does not match.
_TAKES_MEDICINE = re.compile(
    r"\b(?:take|takes|taking|taken)\b(?:\s+\w+){0,3}\s+\b(?:insulin|pills?|medicines?|medications?|drugs?)\b",
    re.IGNORECASE,
)
_INCREASES = re.compile(
    r"\b(?:increas(?:e|es|ed|ing)|rais(?:e|es|ed|ing)|elevat(?:e|es|ed|ing)|higher)\b",
    re.IGNORECASE,
)
_REDUCES = re.compile(
    r"\b(?:reduc(?:e|es|ed|ing)|lowers?|lowered|lowering|decreas(?:e|es|ed|ing))\b",
    re.IGNORECASE,
)
_PREDICTS = re.compile(
    r"\b(?:predicts?|predicted|predicting|predictions?|predictive)\b",
    re.IGNORECASE,
)
# "is not for", "contraindicated in", "do not use", "should not be used".
_NEGATION = re.compile(
    r"\b(?:not\s+for|contraindicated|do\s+not\s+use|should\s+not\s+be\s+used)\b",
    re.IGNORECASE,
)


def clause_spans(text: str) -> list[tuple[int, int]]:
    """Character ranges for clauses. Soft line wraps stay inside the clause."""
    spans: list[tuple[int, int]] = []
    start = 0
    index = 0
    length = len(text)
    while index < length:
        if text[index] in ".!?":
            end = index + 1
            if text[start:end].strip():
                spans.append((start, end))
            index = end
            while index < length and text[index] in " \t":
                index += 1
            if index < length and text[index] == "\n":
                index += 1
            start = index
            continue
        if text[index] == "\n":
            line_end = index
            next_index = index + 1
            while next_index < length and text[next_index] == "\n":
                next_index += 1
            blank = next_index > index + 1
            stripped = text[next_index:].lstrip(" \t")
            bullet = stripped.startswith(_BULLET)
            first = stripped[:1]
            soft = (not blank) and (not bullet) and (first.islower() or first in "([\"'" or first.isdigit())
            if soft:
                index += 1
                continue
            if text[start:line_end].strip():
                spans.append((start, line_end))
            start = next_index
            index = next_index
            continue
        index += 1
    if text[start:].strip():
        spans.append((start, length))
    return spans or ([(0, length)] if text.strip() else [])


def _overlaps(left: Span, right: Span) -> bool:
    return left.start < right.end and right.start < left.end


def _same_text(left: Span, right: Span) -> bool:
    return left.text.casefold().strip() == right.text.casefold().strip()


def _clause_index(clauses: list[tuple[int, int]], span: Span) -> int | None:
    for index, (start, end) in enumerate(clauses):
        if start <= span.start < end:
            return index
    for index, (start, _end) in enumerate(clauses):
        if span.start < start:
            return index
    return len(clauses) - 1 if clauses else None


def _support(text: str, clauses: list[tuple[int, int]], head: Span, tail: Span) -> str:
    """Text from the earlier clause through the later mention.

    A lead-in such as "caused by diabetes such as" is included. A verb that
    sits after the later mention, in a following clause, is not.
    """
    left, right = (head, tail) if head.start <= tail.start else (tail, head)
    clause_at = _clause_index(clauses, left)
    start = clauses[clause_at][0] if clause_at is not None else left.start
    return text[start : right.end]


def _negation_window(text: str, clauses: list[tuple[int, int]], head: Span, tail: Span) -> str:
    """Text that can negate the pair, and not a later sentence.

    In one clause this is the lead-in plus the words between the two names, so
    "Do not use metformin in type 1 diabetes" counts. Across clauses only the
    gap between the names counts, so an earlier "not for" does not cancel a
    later "treats".
    """
    left, right = (head, tail) if head.start <= tail.start else (tail, head)
    left_clause = _clause_index(clauses, left)
    right_clause = _clause_index(clauses, right)
    if left_clause is not None and left_clause == right_clause:
        return text[clauses[left_clause][0] : right.start]
    if right_clause is not None:
        return text[clauses[right_clause][0] : right.start]
    return text[left.end : right.start]


def _negated(text: str, clauses: list[tuple[int, int]], head: Span, tail: Span) -> bool:
    return _NEGATION.search(_negation_window(text, clauses, head, tail)) is not None


def _supported(relation: str, support: str) -> bool:
    """ASSOCIATED_WITH and MEASURED_BY need no extra cue. Stronger labels do.

    CONTRAINDICATED_FOR is decided from the negation window, not this string.
    """
    if relation in {"ASSOCIATED_WITH", "MEASURED_BY"}:
        return True
    if relation == "CONTRAINDICATED_FOR":
        return False
    if relation == "CAUSES":
        return _CAUSAL.search(support) is not None
    if relation == "TREATS":
        return _THERAPEUTIC.search(support) is not None or _TAKES_MEDICINE.search(support) is not None
    if relation == "INCREASES":
        return _INCREASES.search(support) is not None
    if relation == "REDUCES":
        return _REDUCES.search(support) is not None
    if relation == "PREDICTS":
        return _PREDICTS.search(support) is not None
    return False


def _narrow(allowed: tuple[str, ...], support: str) -> tuple[str, ...]:
    return tuple(relation for relation in allowed if _supported(relation, support))


def _between(text: str, head: Span, tail: Span) -> str:
    left, right = (head, tail) if head.start <= tail.start else (tail, head)
    return text[left.end : right.start]


def association_holds(text: str, clauses: list[tuple[int, int]], head: Span, tail: Span) -> bool:
    """Drop an association glued across a sentence, a bullet, or a life-goal phrase."""
    if is_outcome_phrase(head.text) or is_outcome_phrase(tail.text):
        return False
    gap = _between(text, head, tail)
    if re.search(r"[.!?]", gap):
        return False
    if _BULLET in gap and _GOVERNS.search(_support(text, clauses, head, tail)) is None:
        return False
    return _SEPARATE_CONJUNCT.match(re.sub(r"\s+", " ", gap)) is None


def candidate_pairs(text: str, spans: list[Span]) -> tuple[list[Candidate], dict[str, int]]:
    """Return legal pairs and counts of pairs the matrix or the evidence rule dropped."""
    rejected: dict[str, int] = {}
    chosen: list[Candidate] = []
    seen: set[tuple[int, int, int, int]] = set()
    clauses = clause_spans(text)
    buckets: list[list[Span]] = [[] for _ in clauses]
    for span in spans:
        index = _clause_index(clauses, span)
        if index is not None:
            buckets[index].append(span)

    def consider(head: Span, tail: Span, window: bool) -> None:
        if head is tail or _overlaps(head, tail) or _same_text(head, tail):
            return
        if window and abs(head.start - tail.start) > _WINDOW_CHARS:
            return
        identity = (head.start, head.end, tail.start, tail.end)
        if identity in seen:
            return
        allowed = allowed_relations(head.label, tail.label)
        if not allowed:
            key = f"{head.label}->{tail.label}"
            rejected[key] = rejected.get(key, 0) + 1
            seen.add(identity)
            return
        narrowed = _narrow(allowed, _support(text, clauses, head, tail))
        if _negated(text, clauses, head, tail):
            kept = tuple(relation for relation in narrowed if relation != "TREATS")
            if "CONTRAINDICATED_FOR" in allowed:
                kept = tuple(dict.fromkeys((*kept, "CONTRAINDICATED_FOR")))
            narrowed = kept
        if "ASSOCIATED_WITH" in narrowed and not association_holds(text, clauses, head, tail):
            narrowed = tuple(relation for relation in narrowed if relation != "ASSOCIATED_WITH")
        if not narrowed:
            key = f"evidence:{head.label}->{tail.label}"
            rejected[key] = rejected.get(key, 0) + 1
            seen.add(identity)
            return
        seen.add(identity)
        chosen.append(Candidate(head, tail, narrowed))

    for index, inside in enumerate(buckets):
        start, end = clauses[index]
        crowded = len(inside) > _MAX_CLAUSE_ENTITIES or (end - start) > _WINDOW_CHARS
        for head in inside:
            for tail in inside:
                consider(head, tail, window=crowded)
        if index + 1 >= len(buckets):
            continue
        for head in inside:
            for tail in buckets[index + 1]:
                consider(head, tail, window=True)
                consider(tail, head, window=True)
    return chosen, rejected
