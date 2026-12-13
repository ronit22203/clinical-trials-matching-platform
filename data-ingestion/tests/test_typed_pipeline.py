"""The type matrix drops illegal pairs before any model call."""

import unittest

from src.processors.entity_spans import (
    gloss_free_surface,
    is_outcome_phrase,
    mask_pronunciations,
    refine_label,
)
from src.processors.relation_candidates import candidate_pairs, clause_spans
from src.processors.relation_classify import parse_labels
from src.processors.relation_schema import Candidate, Span, allowed_relations


def span(text: str, label: str, start: int, end: int) -> Span:
    return Span(text, label, start, end, score=0.9)


class MatrixTests(unittest.TestCase):
    def test_diabetes_cannot_treat_a_clinician(self) -> None:
        self.assertEqual(allowed_relations("Condition", "Clinician"), ())

    def test_diabetes_cannot_treat_a_lifestyle_factor(self) -> None:
        allowed = allowed_relations("Condition", "LifestyleFactor")
        self.assertNotIn("TREATS", allowed)
        self.assertIn("ASSOCIATED_WITH", allowed)

    def test_medication_may_treat_a_condition(self) -> None:
        self.assertIn("TREATS", allowed_relations("Medication", "Condition"))
        self.assertNotIn("ASSOCIATED_WITH", allowed_relations("Medication", "Condition"))

    def test_biomarker_pair_is_not_a_treatment(self) -> None:
        allowed = allowed_relations("Biomarker", "Biomarker")
        self.assertIn("ASSOCIATED_WITH", allowed)
        self.assertIn("INCREASES", allowed)
        self.assertIn("REDUCES", allowed)
        self.assertIn("PREDICTS", allowed)
        self.assertNotIn("TREATS", allowed)

    def test_condition_pair_keeps_causes_beside_association(self) -> None:
        allowed = allowed_relations("Condition", "Condition")
        for relation in ("ASSOCIATED_WITH", "INCREASES", "REDUCES", "PREDICTS", "CAUSES"):
            self.assertIn(relation, allowed)
        self.assertNotIn("TREATS", allowed)

    def test_lifestyle_factor_may_change_a_biomarker(self) -> None:
        allowed = allowed_relations("LifestyleFactor", "Biomarker")
        for relation in ("ASSOCIATED_WITH", "INCREASES", "REDUCES", "PREDICTS"):
            self.assertIn(relation, allowed)
        self.assertNotIn("TREATS", allowed)

    def test_biomarker_may_be_measured_by_a_test(self) -> None:
        self.assertEqual(
            allowed_relations("Biomarker", "DiagnosticTest"),
            ("MEASURED_BY",),
        )

    def test_condition_may_cause_a_symptom(self) -> None:
        self.assertIn("CAUSES", allowed_relations("Condition", "Symptom"))


class PairTests(unittest.TestCase):
    def test_illegal_pair_is_removed_before_classification(self) -> None:
        text = "Diabetes is managed with help from a dentist."
        spans = [
            span("Diabetes", "Condition", 0, 8),
            span("dentist", "Clinician", text.index("dentist"), text.index("dentist") + 7),
        ]
        pairs, rejected = candidate_pairs(text, spans)
        self.assertEqual(pairs, [])
        self.assertEqual(rejected["Condition->Clinician"], 1)

    def test_a_clinician_in_the_next_clause_is_still_blocked(self) -> None:
        text = "Metformin treats diabetes. A dentist checks teeth."
        spans = [
            span("Metformin", "Medication", 0, 9),
            span("diabetes", "Condition", 17, 25),
            span("dentist", "Clinician", text.index("dentist"), text.index("dentist") + 7),
        ]
        pairs, _rejected = candidate_pairs(text, spans)
        tails = {pair.tail.text for pair in pairs}
        self.assertIn("diabetes", tails)
        self.assertNotIn("dentist", tails)

    def test_adjacent_clauses_can_pair(self) -> None:
        text = "Problems caused by diabetes such as:\n• heart attack"
        diabetes = text.index("diabetes")
        attack = text.index("heart attack")
        spans = [
            span("diabetes", "Condition", diabetes, diabetes + len("diabetes")),
            span("heart attack", "Condition", attack, attack + len("heart attack")),
        ]
        pairs, _rejected = candidate_pairs(text, spans)
        directed = [
            pair for pair in pairs if pair.head.text == "diabetes" and pair.tail.text == "heart attack"
        ]
        self.assertEqual(len(directed), 1)
        self.assertIn("CAUSES", directed[0].allowed)

    def test_pairs_stop_after_one_clause(self) -> None:
        text = "Heart attack is listed.\nPeople rest afterward.\nStroke is separate."
        attack = text.index("Heart attack")
        stroke = text.index("Stroke")
        spans = [
            span("Heart attack", "Condition", attack, attack + len("Heart attack")),
            span("Stroke", "Condition", stroke, stroke + len("Stroke")),
        ]
        pairs, _rejected = candidate_pairs(text, spans)
        self.assertEqual(pairs, [])

    def test_soft_wrap_stays_in_one_clause(self) -> None:
        text = "Metformin\ntreats diabetes."
        self.assertEqual(len(clause_spans(text)), 1)
        diabetes = text.index("diabetes")
        spans = [
            span("Metformin", "Medication", 0, len("Metformin")),
            span("diabetes", "Condition", diabetes, diabetes + len("diabetes")),
        ]
        pairs, _rejected = candidate_pairs(text, spans)
        self.assertTrue(any("TREATS" in pair.allowed for pair in pairs))

    def test_co_listed_conditions_stay_an_association(self) -> None:
        text = "Heart attack or stroke can happen."
        stroke = text.index("stroke")
        spans = [
            span("Heart attack", "Condition", 0, len("Heart attack")),
            span("stroke", "Condition", stroke, stroke + len("stroke")),
        ]
        pairs, _rejected = candidate_pairs(text, spans)
        self.assertTrue(pairs)
        for pair in pairs:
            self.assertIn("ASSOCIATED_WITH", pair.allowed)
            self.assertNotIn("CAUSES", pair.allowed)
            self.assertNotIn("INCREASES", pair.allowed)
            self.assertNotIn("TREATS", pair.allowed)

    def test_food_choices_do_not_treat_without_therapeutic_wording(self) -> None:
        text = "Healthy food choices matter for diabetes."
        diabetes = text.index("diabetes")
        spans = [
            span("Healthy food choices", "LifestyleFactor", 0, len("Healthy food choices")),
            span("diabetes", "Condition", diabetes, diabetes + len("diabetes")),
        ]
        pairs, _rejected = candidate_pairs(text, spans)
        directed = [pair for pair in pairs if pair.head.text == "Healthy food choices"]
        self.assertEqual(len(directed), 1)
        self.assertNotIn("TREATS", directed[0].allowed)
        self.assertIn("ASSOCIATED_WITH", directed[0].allowed)

    def test_a_later_clause_verb_does_not_license_the_previous_pair(self) -> None:
        text = "• heart attack\n• eye problems that can lead to blindness"
        attack = text.index("heart attack")
        eye = text.index("eye problems")
        blind = text.index("blindness")
        spans = [
            span("heart attack", "Condition", attack, attack + len("heart attack")),
            span("eye problems", "Condition", eye, eye + len("eye problems")),
            span("blindness", "Symptom", blind, blind + len("blindness")),
        ]
        pairs, _rejected = candidate_pairs(text, spans)
        crossed = [
            pair
            for pair in pairs
            if {pair.head.text, pair.tail.text} == {"heart attack", "eye problems"}
        ]
        self.assertEqual(crossed, [])
        caused = [
            pair for pair in pairs if pair.head.text == "eye problems" and pair.tail.text == "blindness"
        ]
        self.assertEqual(len(caused), 1)
        self.assertIn("CAUSES", caused[0].allowed)

    def test_stress_raising_blood_sugar_keeps_increases(self) -> None:
        text = "Stress can raise your blood sugar."
        sugar = text.index("blood sugar")
        spans = [
            span("Stress", "Symptom", 0, len("Stress")),
            span("blood sugar", "Biomarker", sugar, sugar + len("blood sugar")),
        ]
        pairs, _rejected = candidate_pairs(text, spans)
        directed = [pair for pair in pairs if pair.head.text == "Stress"]
        self.assertEqual(len(directed), 1)
        self.assertIn("INCREASES", directed[0].allowed)

    def test_a_period_between_mentions_is_not_an_association(self) -> None:
        text = "Manage your diabetes. When your blood sugar is high, rest."
        sugar = text.index("blood sugar")
        spans = [
            span("diabetes", "Condition", text.index("diabetes"), text.index("diabetes") + len("diabetes")),
            span("blood sugar", "Biomarker", sugar, sugar + len("blood sugar")),
        ]
        pairs, _rejected = candidate_pairs(text, spans)
        self.assertFalse(any("ASSOCIATED_WITH" in pair.allowed for pair in pairs))

    def test_a_bullet_between_types_is_not_an_association(self) -> None:
        text = "Type 2 is the most common type of diabetes.\n• Gestational diabetes can occur."
        gestational = text.index("Gestational diabetes")
        spans = [
            span("Type 2", "Condition", text.index("Type 2"), text.index("Type 2") + len("Type 2")),
            span("Gestational diabetes", "Condition", gestational, gestational + len("Gestational diabetes")),
        ]
        pairs, _rejected = candidate_pairs(text, spans)
        self.assertEqual(pairs, [])

    def test_hdl_or_good_cholesterol_stays(self) -> None:
        text = 'HDL or “good” cholesterol helps.'
        cholesterol = text.index("cholesterol")
        spans = [
            span("HDL", "Biomarker", 0, 3),
            span("cholesterol", "Biomarker", cholesterol, cholesterol + len("cholesterol")),
        ]
        pairs, _rejected = candidate_pairs(text, spans)
        self.assertTrue(any("ASSOCIATED_WITH" in pair.allowed for pair in pairs))

    def test_a_life_goal_is_not_an_entity_phrase(self) -> None:
        self.assertTrue(is_outcome_phrase("long and active life"))
        self.assertFalse(is_outcome_phrase("healthy food choices"))

    def test_heart_attack_is_a_condition(self) -> None:
        self.assertEqual(refine_label("heart attack", "Symptom"), "Condition")
        self.assertEqual(refine_label("thirst", "Symptom"), "Symptom")

    def test_not_for_is_a_contraindication_and_not_a_treatment(self) -> None:
        text = "GLUCOPHAGE is not for people with type 1 diabetes."
        disease = text.index("type 1 diabetes")
        spans = [
            span("GLUCOPHAGE", "Medication", 0, len("GLUCOPHAGE")),
            span("type 1 diabetes", "Condition", disease, disease + len("type 1 diabetes")),
        ]
        pairs, _rejected = candidate_pairs(text, spans)
        directed = [pair for pair in pairs if pair.head.text == "GLUCOPHAGE"]
        self.assertEqual(len(directed), 1)
        self.assertIn("CONTRAINDICATED_FOR", directed[0].allowed)
        self.assertNotIn("TREATS", directed[0].allowed)

    def test_do_not_use_before_the_drug_is_a_contraindication(self) -> None:
        text = "Do not use metformin in patients with metabolic acidosis."
        drug = text.index("metformin")
        disease = text.index("metabolic acidosis")
        spans = [
            span("metformin", "Medication", drug, drug + len("metformin")),
            span("metabolic acidosis", "Condition", disease, disease + len("metabolic acidosis")),
        ]
        pairs, _rejected = candidate_pairs(text, spans)
        directed = [pair for pair in pairs if pair.head.text == "metformin"]
        self.assertEqual(len(directed), 1)
        self.assertEqual(directed[0].allowed, ("CONTRAINDICATED_FOR",))

    def test_an_earlier_not_for_does_not_cancel_a_later_treats(self) -> None:
        text = "Metformin is not for type 1 diabetes. It treats type 2 diabetes."
        first = text.index("type 1 diabetes")
        second = text.index("type 2 diabetes")
        drug = text.index("Metformin")
        spans = [
            span("Metformin", "Medication", drug, drug + len("Metformin")),
            span("type 1 diabetes", "Condition", first, first + len("type 1 diabetes")),
            span("type 2 diabetes", "Condition", second, second + len("type 2 diabetes")),
        ]
        pairs, _rejected = candidate_pairs(text, spans)
        blocked = [
            pair for pair in pairs if pair.head.text == "Metformin" and pair.tail.text == "type 1 diabetes"
        ]
        treated = [
            pair for pair in pairs if pair.head.text == "Metformin" and pair.tail.text == "type 2 diabetes"
        ]
        self.assertEqual(len(blocked), 1)
        self.assertIn("CONTRAINDICATED_FOR", blocked[0].allowed)
        self.assertNotIn("TREATS", blocked[0].allowed)
        self.assertEqual(len(treated), 1)
        self.assertIn("TREATS", treated[0].allowed)
        self.assertNotIn("CONTRAINDICATED_FOR", treated[0].allowed)

    def test_take_insulin_counts_as_treatment(self) -> None:
        text = "Type 1 diabetes means you need to take insulin every day."
        insulin = text.index("insulin")
        spans = [
            span("insulin", "Medication", insulin, insulin + len("insulin")),
            span("Type 1 diabetes", "Condition", 0, len("Type 1 diabetes")),
        ]
        pairs, _rejected = candidate_pairs(text, spans)
        directed = [pair for pair in pairs if pair.head.text == "insulin"]
        self.assertEqual(len(directed), 1)
        self.assertIn("TREATS", directed[0].allowed)

    def test_distant_entities_in_a_long_line_are_not_paired(self) -> None:
        gap = " " * 500
        text = f"Metformin{gap}diabetes"
        spans = [
            span("Metformin", "Medication", 0, 9),
            span("diabetes", "Condition", text.index("diabetes"), text.index("diabetes") + 8),
        ]
        pairs, _rejected = candidate_pairs(text, spans)
        self.assertEqual(pairs, [])


class ParseTests(unittest.TestCase):
    def test_label_outside_the_pair_allowance_is_dropped(self) -> None:
        head = span("HbA1c", "Biomarker", 0, 5)
        tail = span("A1C test", "DiagnosticTest", 6, 14)
        pair = Candidate(head, tail, ("MEASURED_BY",))
        chosen = parse_labels({"labels": [{"pair": 0, "relation": "TREATS"}]}, [pair])
        self.assertEqual(chosen, [None])

    def test_none_is_not_stored(self) -> None:
        head = span("Metformin", "Medication", 0, 9)
        tail = span("diabetes", "Condition", 10, 18)
        pair = Candidate(head, tail, ("TREATS", "CAUSES"))
        chosen = parse_labels({"labels": [{"pair": 0, "relation": "NONE"}]}, [pair])
        self.assertEqual(chosen, [None])

    def test_allowed_label_is_kept(self) -> None:
        head = span("Metformin", "Medication", 0, 9)
        tail = span("diabetes", "Condition", 10, 18)
        pair = Candidate(head, tail, ("TREATS", "CAUSES"))
        chosen = parse_labels({"labels": [{"pair": 0, "relation": "treats"}]}, [pair])
        self.assertEqual(chosen, ["TREATS"])


class PronunciationTests(unittest.TestCase):
    def test_hyphenated_gloss_is_blanked_without_shifting_offsets(self) -> None:
        text = "The A1C (A-one-C) test checks sugar."
        masked, glosses = mask_pronunciations(text)
        self.assertEqual(len(masked), len(text))
        self.assertNotIn("A-one-C", masked)
        self.assertIn("A1C", masked)
        start = text.index("(A-one-C)")
        self.assertIsNone(gloss_free_surface(text, start, start + len("(A-one-C)"), glosses))

    def test_abbreviation_and_alias_parentheses_stay(self) -> None:
        for text in ("Blood pressure (BP) is checked.", "the sugar (glucose) from food"):
            masked, _glosses = mask_pronunciations(text)
            self.assertEqual(masked, text)

    def test_gloss_inside_a_name_is_removed(self) -> None:
        text = "Gestational (jest-TAY-shun-al) diabetes can occur."
        _masked, glosses = mask_pronunciations(text)
        start = text.index("Gestational")
        end = text.index("diabetes") + len("diabetes")
        _kept_start, _kept_end, surface = gloss_free_surface(text, start, end, glosses)
        self.assertEqual(surface, "Gestational diabetes")

    def test_hepatitis_and_pneumonia_glosses_are_blanked(self) -> None:
        text = "pneumonia (nu-mo-nya) shot, hepatitis B (HEP-uh-TY-tiss) shot, cholesterol (ko-LESS-tuh-ruhl)"
        masked, _glosses = mask_pronunciations(text)
        self.assertNotIn("nu-mo-nya", masked)
        self.assertNotIn("HEP-uh-TY-tiss", masked)
        self.assertNotIn("ko-LESS-tuh-ruhl", masked)
        self.assertIn("pneumonia", masked)
        self.assertIn("hepatitis B", masked)
        self.assertIn("cholesterol", masked)


if __name__ == "__main__":
    unittest.main()
