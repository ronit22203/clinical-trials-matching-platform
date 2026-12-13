"""Stage 3. Ask the configured chat model which allowed label holds, or NONE."""

from __future__ import annotations

from collections.abc import Callable

from src.processors.relation_schema import Candidate

_BATCH = 12


def build_prompt(chunk: str, pairs: list[Candidate]) -> str:
    """Bounded classification. The model cannot introduce new entity strings."""
    lines = []
    for index, pair in enumerate(pairs):
        allowed = ", ".join([*pair.allowed, "NONE"])
        lines.append(
            f"{index}. head {pair.head.text} ({pair.head.label}) -> "
            f"tail {pair.tail.text} ({pair.tail.label}). Allowed: {allowed}"
        )
    numbered = "\n".join(lines)
    return f"""\
Choose a relation for each numbered pair. The relation points from the head to the tail. \
Use only the text. The head and tail strings are fixed. \
Choose CAUSES, TREATS, INCREASES, REDUCES, or PREDICTS only when the text states that stronger link from the head to the tail. \
Choose CONTRAINDICATED_FOR when the text says the head is not for, contraindicated in, or should not be used for the tail. \
Choose ASSOCIATED_WITH when the text links them without that stronger claim. \
Choose NONE when the text does not state a link from the head to the tail. \
Choose only from that pair's Allowed list.
Output ONLY JSON: {{"labels":[{{"pair":0,"relation":"NONE"}}]}}

Text:
{chunk}

Pairs:
{numbered}

Output:"""


def parse_labels(payload: dict, pairs: list[Candidate]) -> list[str | None]:
    """Keep a label only when it is in that pair's allowed set."""
    chosen: list[str | None] = [None] * len(pairs)
    rows = payload.get("labels", [])
    if not isinstance(rows, list):
        return chosen
    for row in rows:
        if not isinstance(row, dict):
            continue
        try:
            index = int(row.get("pair"))
        except (TypeError, ValueError):
            continue
        if not 0 <= index < len(pairs):
            continue
        relation = str(row.get("relation", "")).strip().upper().replace(" ", "_").replace("-", "_")
        if relation in pairs[index].allowed:
            chosen[index] = relation
    return chosen


def classify_pairs(
    chunk: str,
    pairs: list[Candidate],
    complete: Callable[[str], dict | None],
) -> list[str | None] | None:
    """Return one allowed relation or None for each pair.

    ``None`` for the whole call means the classifier failed. The chunk must
    stay unprocessed. An empty pair list is a successful empty result.
    """
    if not pairs:
        return []
    chosen: list[str | None] = [None] * len(pairs)
    for start in range(0, len(pairs), _BATCH):
        batch = pairs[start : start + _BATCH]
        parsed = complete(build_prompt(chunk, batch))
        if not isinstance(parsed, dict):
            return None
        for offset, relation in enumerate(parse_labels(parsed, batch)):
            chosen[start + offset] = relation
    return chosen
