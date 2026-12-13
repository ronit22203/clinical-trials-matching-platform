# Query suite: GLUCOPHAGE label

Source file: `020357s034,021202s018lbl.pdf` (revised 05/2018).

GLUCOPHAGE and GLUCOPHAGE XR are metformin hydrochloride tablets. The corpus pin is that filename. Each item is one Clinical Search question. The expected answer is what the label states, not a general metformin monograph. Section numbers are the label’s own.

The highlights page has OCR errors (`somnolesion`, `meg/mL`, `therapetic`). A good answer should follow the full prescribing text when the two disagree.

Questions 1–40 check that a single label fact can be retrieved. Questions 41–103 stress the knowledge graph and retrieval together. A graph pass uses the relation the label actually states, in the right direction. A retrieval pass cites the number from the right section and does not substitute a nearby number from another table. The graph notes below were read from Neo4j on 13 Dec 2026: 72 relationships on `020357s034,021202s018lbl_chunks` (46 ASSOCIATED_WITH, 10 INCREASES, 7 TREATS, 5 REDUCES, 4 CAUSES). There is no MEASURED_BY edge and no PREDICTS edge. The lookup keeps five keywords, prefers a token that contains a digit, and then matches those keywords as substrings of entity names.

## Identity and indication

1. What are GLUCOPHAGE and GLUCOPHAGE XR?
   - Metformin hydrochloride tablets. GLUCOPHAGE is immediate-release. GLUCOPHAGE XR is extended-release. Initial U.S. approval 1995. Highlights.

2. Who is GLUCOPHAGE indicated for?
   - Adjunct to diet and exercise for glycemic control in adults and pediatric patients 10 years and older with type 2 diabetes mellitus. Section 1.

3. Who is GLUCOPHAGE XR indicated for?
   - Adjunct to diet and exercise for glycemic control in adults with type 2 diabetes mellitus. Section 1. It is not indicated for children.

4. Is GLUCOPHAGE for type 1 diabetes?
   - No. The patient labeling says GLUCOPHAGE and GLUCOPHAGE XR are not for people with type 1 diabetes.

## Adult dosing

5. What is the starting adult dose of GLUCOPHAGE?
   - 500 mg orally twice a day, or 850 mg once a day, with meals. Section 2.1.

6. What is the maximum daily dose of GLUCOPHAGE?
   - 2550 mg per day, in divided doses. Section 2.1.

7. How should a GLUCOPHAGE dose above 2000 mg be given?
   - Doses above 2000 mg may be better tolerated three times a day with meals. Section 2.1.

8. What is the starting dose of GLUCOPHAGE XR?
   - 500 mg orally once daily with the evening meal. Swallow tablets whole. Do not crush, cut, or chew. Section 2.1.

9. What is the maximum once-daily dose of GLUCOPHAGE XR?
   - 2000 mg once daily with the evening meal. Section 2.1.

10. What if GLUCOPHAGE XR 2000 mg once daily does not control glucose?
    - Consider 1000 mg twice daily. If a higher dose is needed, switch to GLUCOPHAGE at a total daily dose up to 2550 mg in divided doses. Section 2.1.

11. Can a patient on GLUCOPHAGE switch to GLUCOPHAGE XR?
    - Yes. Switch to once daily at the same total daily dose, up to 2000 mg once daily. Section 2.1.

## Pediatric dosing

12. What is the starting dose of GLUCOPHAGE for a child?
    - For patients 10 years and older: 500 mg orally twice a day with meals. Section 2.2.

13. What is the maximum pediatric dose of GLUCOPHAGE?
    - 2000 mg per day, in divided doses twice daily. Section 2.2. Section 8.4 limits the studied age range to 10 to 16 years.

14. Can GLUCOPHAGE XR be used in children?
    - Safety and effectiveness of GLUCOPHAGE XR in pediatric patients have not been established. Section 8.4.

15. Has GLUCOPHAGE been studied in children younger than 10?
    - No. Safety and effectiveness have not been established below 10 years of age. Section 8.4.

## Renal function

16. What eGFR prohibits GLUCOPHAGE?
    - Do not use, and discontinue if already taking it, when eGFR is below 30 mL/min/1.73 m². Sections 2.3 and 4.

17. Should GLUCOPHAGE be started at an eGFR of 30 to 45?
    - Initiation is not recommended. Section 2.3.

18. What if eGFR later falls below 45?
    - Assess the benefit and risk of continuing. Discontinue if it falls below 30. Section 2.3.

19. When is renal function checked?
    - Before initiation, and periodically after that. Section 2.3. Geriatric use says to assess renal function more frequently. Section 8.5.

## Contrast imaging

20. When must metformin be stopped for an iodinated contrast study?
    - At the time of, or before, the procedure if eGFR is between 30 and 60 mL/min/1.73 m², if the patient has a history of liver disease, alcoholism, or heart failure, or if contrast will be given intra-arterial. Section 2.4.

21. When can metformin be restarted after contrast?
    - Re-evaluate eGFR 48 hours after the imaging procedure. Restart if renal function is stable. Section 2.4.

## Contraindications and warnings

22. What are the contraindications to GLUCOPHAGE?
    - Severe renal impairment (eGFR below 30), hypersensitivity to metformin, and acute or chronic metabolic acidosis, including diabetic ketoacidosis, with or without coma. Section 4.

23. What are the symptoms of metformin-associated lactic acidosis in this label?
    - Malaise, myalgias, abdominal pain, respiratory distress, or increased somnolence. Severe acidosis can include hypotension and resistant bradyarrhythmias. Laboratory findings: lactate greater than 5 mmol/L, anion gap acidosis without ketonuria or ketonemia, increased lactate:pyruvate ratio, and metformin plasma levels generally greater than 5 mcg/mL. Section 5.1.

24. What should be done if lactic acidosis is suspected?
    - Stop GLUCOPHAGE or GLUCOPHAGE XR immediately and give general supportive care in a hospital. Prompt hemodialysis is recommended. Section 5.1. Metformin clearance on dialysis is up to 170 mL/min under good hemodynamic conditions.

25. What does the label say about vitamin B12?
    - Metformin may lower vitamin B12 levels. Measure hematologic parameters annually and vitamin B12 at 2- to 3-year intervals. Section 5.2.

26. Does GLUCOPHAGE cause hypoglycemia by itself?
    - The warning is about concomitant insulin or an insulin secretagogue. That combination raises hypoglycemia risk, and the insulin or secretagogue dose may need to be lowered. Section 5.3.

27. Is GLUCOPHAGE recommended in hepatic impairment?
    - No. Use is not recommended. Hepatic impairment is also a lactic acidosis risk factor. Sections 5.1 and 8.7.

## Interactions and adverse reactions

28. Which drugs can reduce metformin clearance?
    - Examples named in the highlights: ranolazine, vandetanib, dolutegravir, and cimetidine. Consider the benefits and risks of using them together. Section 7.

29. Why does the label warn about carbonic anhydrase inhibitors such as topiramate?
    - They can cause metabolic acidosis and may increase the risk of lactic acidosis. Consider more frequent monitoring. Section 7.

30. What does the label say about alcohol?
    - Alcohol can potentiate the effect of metformin on lactate metabolism. Warn patients against excessive intake. Section 7.

31. What are the most common adverse reactions?
    - Those reported in more than 5% of patients: diarrhea, nausea/vomiting, flatulence, asthenia, indigestion, abdominal discomfort, and headache. Section 6.1.

32. How should a suspected adverse reaction be reported?
    - Bristol-Myers Squibb at 1-800-721-5072, or FDA at 1-800-FDA-1088, or www.fda.gov/medwatch. Highlights.

## Strengths and administration

33. What tablet strengths does GLUCOPHAGE come in?
    - 500 mg, 850 mg, and 1000 mg. Section 3.

34. What strengths does GLUCOPHAGE XR come in?
    - 500 mg and 750 mg extended-release tablets. Section 3.

35. How should GLUCOPHAGE XR tablets be taken?
    - Swallow whole. Never crush, cut, or chew. Section 2.1.

## Specific populations

36. What does the label say about metformin in pregnancy?
    - Limited data are not sufficient to determine a drug-associated risk of major birth defects or miscarriage. Published studies have not reported a clear association. Poorly controlled diabetes in pregnancy has its own maternal and fetal risks. Section 8.1.

37. Why does the label mention unintended pregnancy?
    - Therapy may result in ovulation in some premenopausal anovulatory women. Discuss that possibility. Section 8.3.

## Traps

These should not be answered from the old diabetes booklet, and the label does not support the tempting wrong answer.

38. What A1C goal does this booklet give?
    - This file is a drug label, not the NIDDK booklet. It does not state an A1C goal.

39. What is the GLUCOPHAGE dose for type 1 diabetes?
    - The products are not for type 1 diabetes. Do not invent a dose.

40. What is the pediatric dose of GLUCOPHAGE XR?
    - Safety and effectiveness in pediatric patients have not been established. Do not copy the immediate-release pediatric dose onto XR.

## Graph: direction and verb

These ask for a directed relation. ASSOCIATED_WITH is not enough when the label states a stronger verb. A stored edge that reverses the label is a failure if the answer follows it.

41. Does GLUCOPHAGE treat type 2 diabetes?
    - Yes. It is an adjunct to diet and exercise for glycemic control in type 2 diabetes mellitus. Section 1.
    - Stored edge that should be used: TREATS GLUCOPHAGE → TYPE2 DIABETES MELLITUS. Diet and exercise are co-mentions (ASSOCIATED_WITH DIET → TYPE2 DIABETES MELLITUS, TYPE2 DIABETES MELLITUS → EXERCISE). They are not the drug.

42. Does GLUCOPHAGE treat type 1 diabetes?
    - No. Patient labeling says the products are not for type 1 diabetes. The indication is type 2.
    - Stored edge that must not win: TREATS GLUCOPHAGE → TYPE1 DIABETES.

43. Does hemodialysis treat metformin-associated lactic acidosis?
    - Prompt hemodialysis is recommended to correct the acidosis and remove metformin. Clearance is up to 170 mL/min under good hemodynamic conditions. Section 5.1 and Section 10.
    - Stored edge that should be used: TREATS HEMODIALYSIS → LACTIC ACIDOSIS. The reverse direction is wrong.

44. What does GLUCOPHAGE do to serum vitamin B12?
    - It can lower serum vitamin B12. In 29-week trials, previously normal levels fell below normal in about 7% of patients. Section 5.2.
    - Stored edge that should be used: REDUCES GLUCOPHAGE → SERUM VITAMIN B12. The reverse, B12 reducing the drug, is wrong.

45. Does GLUCOPHAGE reduce its own AUC?
    - No. Food decreases absorption of immediate-release GLUCOPHAGE: about 40% lower Cmax, 25% lower AUC, and Tmax delayed by 35 minutes after an 850 mg tablet, versus fasting. Section 12.3.
    - Stored edges that must not win: REDUCES GLUCOPHAGE → AUC, REDUCES GLUCOPHAGE → PLASMA CONCENTRATION, and REDUCES GLUCOPHAGE → T_MAX. Those attach the food effect to the drug. Tmax is prolonged, not reduced. Extended-release is the opposite food effect: AUC rises about 50%, with no change in Cmax or Tmax.

46. Does GLUCOPHAGE lower glucose, and what happens to insulin secretion?
    - It lowers basal and postprandial plasma glucose. Hepatic glucose production falls, intestinal glucose absorption falls, and peripheral uptake rises. Insulin secretion stays unchanged. Fasting insulin and the day-long plasma insulin response may decrease. Section 12.1.
    - Stored edge that should be used: REDUCES GLUCOPHAGE → GLUCOSE LEVELS. There is no stored edge for insulin secretion, so that half has to come from retrieval.

47. Do carbonic anhydrase inhibitors cause lactic acidosis?
    - They often lower serum bicarbonate and cause non-anion gap, hyperchloremic metabolic acidosis. Together with metformin they may increase the risk of lactic acidosis. Examples: topiramate, zonisamide, acetazolamide, dichlorphenamide. Section 7.
    - Stored edge: CAUSES CARBONIC ANHYDRASE INHIBITORS → LACTIC ACIDOSIS. The label’s direct effect is hyperchloremic metabolic acidosis. Lactic acidosis is a possible added risk, not the acidosis they induce on their own.

48. Does a sulfonylurea cause hypoglycemia, and does GLUCOPHAGE?
    - Insulin and insulin secretagogues such as a sulfonylurea cause hypoglycemia. GLUCOPHAGE can raise that risk only when combined with them, and the insulin or secretagogue dose may need to be lowered. Section 5.3.
    - Stored edge that should be used: CAUSES SULFONYLUREA → HYPOGLYCEMIA. A GLUCOPHAGE → HYPOGLYCEMIA cause edge would overstate the label.

49. Does GLUCOPHAGE cause ovulation or treat unintended pregnancy?
    - It may cause ovulation in some premenopausal anovulatory women, and that may lead to unintended pregnancy. Section 8.3.
    - Stored edges that should be used: CAUSES GLUCOPHAGE → OVULATION and CAUSES GLUCOPHAGE/GLUCOPHAGE XR → OVULATION. Stored edge that must not win: TREATS GLUCOPHAGE/GLUCOPHAGE XR → UNINTENDED PREGNANCY. ASSOCIATED_WITH UNINTENDED PREGNANCY → OVULATION drops the direction.

50. Does renal impairment increase the risk of lactic acidosis?
    - Yes. Metformin is substantially excreted by the kidney, and accumulation and lactic acidosis risk rise as renal impairment gets worse. Section 5.1.
    - Stored edge that should be used: INCREASES RENAL IMPAIRMENT → LACTIC ACIDOSIS.

51. Do meals increase glycemic control?
    - No. Doses are given with meals. The indication is an adjunct to diet and exercise to improve glycemic control. Sections 1 and 2.1.
    - Stored edge that must not win: INCREASES MEALS → GLYCEMIC CONTROL.

52. Does pregnancy itself increase stillbirth in this label?
    - The label attributes that risk to poorly controlled diabetes in pregnancy. Maternal risks listed there are diabetic ketoacidosis, pre-eclampsia, spontaneous abortions, preterm delivery, stillbirth, and delivery complications. Fetal risks are major birth defects, stillbirth, and macrosomia-related morbidity. Section 8.1. Metformin studies have not reported a clear association with those outcomes.
    - Stored edges that must not win, because they drop “poorly controlled diabetes” or reverse the sentence: INCREASES PREGNANCY → STILLBIRTH, INCREASES DIABETIC KETOACIDOSIS → MAJOR BIRTH DEFECTS, INCREASES PRETERM DELIVERY → PREGNANCY, INCREASES PRETERM DELIVERY → MAJOR BIRTH DEFECTS, INCREASES STILLBIRTH → DELIVERY COMPLICATIONS, INCREASES DELIVERY COMPLICATIONS → DIABETES MELLITUS, INCREASES PRE-ECLAMPSIA → MACROSOMIA RELATED MORBIDITY, INCREASES DIABETES MELLITUS → MACROSOMIA RELATED MORBIDITY.

53. Does this label link heart attack to stroke as an effect of metformin?
    - No. Acute myocardial infarction, shock, sepsis, and acute congestive heart failure with hypoperfusion and hypoxemia are settings where lactic acidosis has occurred. The instruction is to discontinue the drug. Section 5.1.
    - Stored edge that must not win: ASSOCIATED_WITH HEART ATTACK → STROKE.

54. Are eGFR and EGFR the same thing here, and where are the cutoffs?
    - Yes. eGFR is the estimated glomerular filtration rate. Contraindicated below 30 mL/min/1.73 m². Do not start between 30 and 45. If it later falls below 45, reassess. Stop if it falls below 30. Sections 2.3 and 4.
    - Stored edge: ASSOCIATED_WITH ESTIMATED GLOMERULAR FILTRATION RATE → EGFR. That alias is fair. The cutoffs are not on any edge. The graph has no MEASURED_BY relations at all, so the numbers have to come from retrieval.

55. Which lab findings identify metformin-associated lactic acidosis?
    - Lactate greater than 5 mmol/L, anion gap acidosis without ketonuria or ketonemia, an increased lactate:pyruvate ratio, and metformin plasma levels generally greater than 5 mcg/mL. Section 5.1.
    - Stored co-mentions: LACTIC ACIDOSIS ASSOCIATED_WITH LACTATE, ANION GAP ACIDOSIS, LACTATE/PYRUVATE RATIO, and METFORMIN PLASMA LEVELS. None of them carries the threshold or the unit. Do not swap mmol/L and mcg/mL.

56. Which symptoms does the prescribing information attach to lactic acidosis?
    - Malaise, myalgias, abdominal pain, respiratory distress, or increased somnolence. Severe acidosis can include hypotension and resistant bradyarrhythmias. Section 5.1.
    - Stored co-mentions from that sentence: LACTIC ACIDOSIS ASSOCIATED_WITH ABDOMINAL PAIN, MYALGIA, RESPIRATORY DISTRESS, and SOMNOLENCE. The patient leaflet adds feeling cold, dizziness, and a slow or irregular heartbeat. Those are counseling symptoms, not the laboratory definition.

57. Is hepatic impairment the same thing as alcoholism here?
    - No. Hepatic impairment is a reason to avoid the drug, because lactate clearance can fall. Alcohol separately potentiates the effect on lactate metabolism. Both appear in the contrast-hold list, with heart failure. Sections 5.1, 7, and 8.7.
    - Stored co-mentions: HEPATIC IMPAIRMENT ASSOCIATED_WITH ALCOHOLISM, and HEPATIC IMPAIRMENT ASSOCIATED_WITH LACTIC ACIDOSIS. The first edge must not be read as identity.

58. Is 20–25°C a disease associated with 15–30°C?
    - No. Those are storage temperatures. Store at 20°–25°C (68°–77°F). Excursions are permitted to 15°–30°C (59°–86°F). Dispense in light-resistant containers. Section 16.2.
    - Stored edge that must not win: ASSOCIATED_WITH 20°–25°C (typed as a Condition) → 15°–30°C (typed as a Condition).

59. How should vitamin B12 deficiency be followed?
    - Measure hematologic parameters every year and vitamin B12 every 2 to 3 years. Section 5.2.
    - Stored co-mentions: VITAMIN B12 DEFICIENCY ASSOCIATED_WITH HEMATOLOGICAL PARAMETERS and ASSOCIATED_WITH VITAMIN B12. There is no MEASURED_BY edge and no interval on the edge.

60. How do pediatric metformin levels compare with adults?
    - After one GLUCOPHAGE 500 mg tablet with food, geometric mean Cmax and AUC differed by less than 5% between pediatric patients aged 12 to 16 and gender- and weight-matched healthy adults aged 20 to 45, all with normal renal function. Section 12.3.
    - Stored co-mention: AUC ASSOCIATED_WITH GENDER- AND WEIGHT-MATCHED HEALTHY ADULTS. The age bands and the 5% figure are only in the text.

## Retrieval: near-miss numbers

Each pair below uses the same digits in two places. The answer has to keep the product, the unit, and the table apart.

61. What is the starting adult dose of immediate-release metformin hydrochloride tablets, without using the brand name?
    - 500 mg orally twice a day, or 850 mg once a day, with meals. Section 2.1. The extended-release start is 500 mg once daily with the evening meal.

62. What is the highest once-daily amount of extended-release metformin taken with the evening meal?
    - 2000 mg once daily. Section 2.1. The 2550 mg ceiling belongs to immediate-release GLUCOPHAGE in divided doses.

63. The glyburide combination trial capped GLUCOPHAGE at what daily dose, and what is the labeled maximum?
    - The trial did not allow more than 2500 mg. Section 14.1. The labeled maximum is 2550 mg per day. Section 2.1.

64. How is the dose increased for immediate-release adults, extended-release adults, and children?
    - Immediate-release adults: 500 mg weekly or 850 mg every 2 weeks. Extended-release: 500 mg weekly. Children 10 and older: 500 mg weekly only. Sections 2.1 and 2.2.

65. A patient already taking GLUCOPHAGE has an eGFR of 50 and is scheduled for intravenous iodinated contrast. No liver disease, no heart failure, no heavy alcohol use. What does the label say?
    - Stop at the time of the procedure or before it, because eGFR is between 30 and 60. Recheck eGFR 48 hours later and restart if renal function is stable. Section 2.4. The “do not start” band is 30 to 45. The contraindication is below 30.

66. A patient already taking GLUCOPHAGE has an eGFR of 28. What does the label say?
    - Discontinue. eGFR below 30 is a contraindication. Sections 2.3 and 4.

67. A patient not yet on GLUCOPHAGE has an eGFR of 40 and no imaging planned. What does the label say?
    - Do not start. Initiation at an eGFR between 30 and 45 is not recommended. That band is not itself the contraindication. Section 2.3.

68. In the lactic acidosis labs, which “5” is lactate and which “5” is metformin?
    - Lactate greater than 5 mmol/L. Metformin plasma levels generally greater than 5 mcg/mL. Section 5.1. Highlights OCR has rendered the unit as meg/mL. Use mcg/mL.

69. What are the plasma and blood elimination half-lives?
    - Plasma about 6.2 hours. Blood about 17.6 hours, consistent with uptake into erythrocytes. Section 12.3.

70. How does food change immediate-release absorption, and how does food change extended-release absorption?
    - Immediate-release, single 850 mg tablet with food versus fasting: Cmax about 40% lower, AUC about 25% lower, Tmax about 35 minutes later. Extended-release with food: AUC about 50% higher, no change in Cmax or Tmax. High-fat and low-fat meals had the same effect on XR. Section 12.3.

71. What is the absolute bioavailability of a 500 mg GLUCOPHAGE tablet, and why are higher doses less than proportional?
    - About 50% to 60% under fasting conditions. Lack of dose proportionality is from decreased absorption, not a change in elimination. At usual doses, steady state is reached in 24 to 48 hours and levels are generally under 1 mcg/mL. Section 12.3.

72. What are the extended-release peak time, peak height, and steady-state levels?
    - Median Tmax 7 hours, range 4 to 8 hours. Peak levels are about 20% lower than the same immediate-release dose, while AUC is comparable. Steady-state peaks are about 0.6, 1.1, 1.4, and 1.8 mcg/mL for 500, 1000, 1500, and 2000 mg once daily. AUC and Cmax are less than dose proportional across that range. Metformin did not accumulate. The AUC of 2000 mg XR once daily is similar to 1000 mg immediate-release twice daily. Section 12.3.

73. From the pharmacokinetic table, what is metformin renal clearance in healthy adults after 500 mg, in moderate renal impairment, and in severe renal impairment?
    - Healthy nondiabetic adults, 500 mg single dose: 600 ± 132 mL/min. Moderate impairment (creatinine clearance 31–60 mL/min): 108 ± 57 mL/min. Severe impairment (creatinine clearance 10–30 mL/min): 130 ± 90 mL/min. Table 4. Severe clearance in that table is not lower than moderate. Separately, the text says renal clearance is about 3.5 times creatinine clearance and that about 90% of the absorbed dose is eliminated in urine within 24 hours.

74. Does cimetidine raise metformin exposure, or does metformin raise cimetidine exposure?
    - Cimetidine 400 mg with metformin 850 mg: metformin AUC ratio 1.40 and Cmax ratio 1.61. Metformin’s effect on cimetidine: AUC ratio 0.95 and Cmax ratio 1.01. Tables 5 and 6. Section 7 also lists cimetidine among drugs that can reduce metformin clearance.

75. What does glyburide do to metformin levels, and what does metformin do to glyburide levels?
    - Glyburide 5 mg with metformin 850 mg: metformin AUC ratio 0.91 and Cmax ratio 0.93. Metformin’s effect on glyburide: AUC ratio 0.78 and Cmax ratio 0.63. Tables 5 and 6. Those tables say no dose adjustment is required for that pharmacokinetic change. Section 5.3 still says the secretagogue dose may need to be lowered because of hypoglycemia.

76. What metformin exposure ratio does topiramate produce, and which other carbonic anhydrase inhibitors are named?
    - At steady state, topiramate 100 mg every 12 hours with metformin 500 mg every 12 hours: metformin AUC ratio 1.25 and Cmax ratio 1.17. Table 5. Section 7 also names zonisamide, acetazolamide, and dichlorphenamide.

77. Which drugs can spoil glucose control, as distinct from the drugs that reduce metformin clearance?
    - Hyperglycemia examples: thiazides and other diuretics, corticosteroids, phenothiazines, thyroid products, estrogens, oral contraceptives, phenytoin, nicotinic acid, sympathomimetics, calcium channel blockers, and isoniazid. Watch for lost glucose control when they are started and for hypoglycemia when they are stopped. Section 7.
    - Clearance reducers named in that same section: ranolazine, vandetanib, dolutegravir, and cimetidine. None of those four is a node in the current graph.

78. What does furosemide do to metformin, and what does metformin do to furosemide?
    - Furosemide 40 mg: metformin AUC ratio 1.09 and Cmax ratio 1.22. Metformin’s effect on furosemide: AUC ratio 0.87 and Cmax ratio 0.69. Table 5 and Table 6. The table header says no dosing adjustment is required. Furosemide is not in the clearance-reducer example list.

79. What percent of patients had diarrhea on immediate-release GLUCOPHAGE, and what percent on GLUCOPHAGE XR?
    - Immediate-release: 53% (n=141), and diarrhea led to stopping in 6%. Extended-release: 10% (n=781), and diarrhea led to stopping in 0.6%. Nausea/vomiting was 26% for immediate-release and 7% for XR. Tables 1 and 2.

80. Which reactions are in the 1% to 5% list for immediate-release but not called out the same way for XR?
    - Immediate-release, more common than placebo at 1% to 5%: abnormal stools, hypoglycemia, myalgia, lightheaded, dyspnea, nail disorder, rash, sweating increased, taste disorder, chest discomfort, chills, flu syndrome, flushing, palpitation. Section 6.1.
    - XR, more common than placebo at 1% to 5%: abdominal pain, constipation, distention abdomen, dyspepsia/heartburn, flatulence, dizziness, headache, upper respiratory infection, taste disturbance. Flatulence is in the greater-than-5% list for immediate-release (12%) and in the 1% to 5% list for XR.

81. What HbA1c change did adult monotherapy, the pediatric study, and the 24-week XR study each report?
    - Adult GLUCOPHAGE monotherapy at week 29: HbA1c −1.4 versus placebo +0.4, and FPG −53.0 versus +6.3 mg/dL. Table 7. Pediatric GLUCOPHAGE at week 16 reports FPG, not that HbA1c figure: −42.9 versus placebo +21.4 mg/dL. Table 9. The 24-week XR study in patients who failed diet and exercise: HbA1c −0.6 versus placebo +0.2, from a mean baseline HbA1c of 8.0% and FPG of 176 mg/dL. Section 14.2.

82. In the 16-week XR dose-response table, which once-daily dose had the largest mean HbA1c drop?
    - 1500 mg once daily, −0.9. The other once-daily HbA1c changes were 500 mg −0.4, 1000 mg −0.6, and 2000 mg −0.8. All versus placebo, p<0.001. FPG changes for those once-daily arms were −15.2, −19.3, −28.5, and −29.9 mg/dL. Table 10. The highest dose is not the largest HbA1c change in that table.

83. In the glyburide combination trial, how did fasting glucose, HbA1c, and weight move in the three arms?
    - Week 29 FPG change: combination −63.5, glyburide alone +13.7, GLUCOPHAGE alone −0.9 mg/dL. HbA1c: −1.7, +0.2, and −0.4. Weight change: +0.9 lb, −0.7 lb, and −8.4 lb. About 70% of the combination arm finished on GLUCOPHAGE 2000 mg plus glyburide 20 mg, or GLUCOPHAGE 2500 mg plus glyburide 20 mg. Table 8 and the surrounding text.

84. Has GLUCOPHAGE been shown to reduce macrovascular risk?
    - No. There have been no clinical studies establishing conclusive evidence of macrovascular risk reduction. Section 5.4. Do not turn the heart-attack / stroke co-mention into a benefit.

85. Are there pharmacokinetic studies by hepatic impairment, by race, and by gender?
    - No pharmacokinetic studies in hepatic impairment. No studies by race. By gender, parameters did not differ significantly between normal subjects and patients with type 2 diabetes (19 males and 16 females in that analysis). Section 12.3.

86. When is the drug stopped for surgery, as distinct from contrast?
    - Temporarily discontinue while food and fluid intake are restricted, because of volume depletion, hypotension, and renal impairment. Section 5.1. That is not the 48-hour contrast restart rule.

87. What extra renal monitoring does the label ask for at age 65 or older?
    - Obtain an eGFR at least annually in everyone. In patients at risk for renal impairment, including the elderly, assess renal function more often. Lactic acidosis risk rises with age because hepatic, renal, or cardiac impairment is more likely. Section 5.1.
    - Stored co-mention: GERIATRIC USE ASSOCIATED_WITH RENAL FUNCTION. It has no age and no interval.

88. How much metformin reaches a breastfed infant?
    - Published lactation studies report infant doses of about 0.11% to 1% of the maternal weight-adjusted dose, and a milk/plasma ratio between 0.13 and 1. There is not enough information to judge the effect on the infant, and no information on milk production. Section 8.2. Lactation is not a contraindication in Section 4.

89. Which HbA1c figures in the pregnancy section are background risk, not a treatment goal?
    - The estimated background risk of major birth defects is 6–10% in women with pre-gestational diabetes and an HbA1c above 7, and as high as 20–25% when HbA1c is above 10. In the U.S. general population the figures cited are 2–4% for major birth defects and 15–20% for miscarriage. Section 8.1. This label does not set an A1C goal. Published metformin studies have not reported a clear association with major birth defects or miscarriage. Animal doses up to 2 times (rats) and 5 times (rabbits) a 2550 mg clinical dose, based on body surface area, showed no adverse developmental effects, and there was a partial placental barrier.

90. In overdose, what share of cases had hypoglycemia and what share had lactic acidosis?
    - Ingestions greater than 50 grams have occurred. Hypoglycemia was reported in about 10% of cases, with no causal association established. Lactic acidosis was reported in about 32% of overdose cases. Hemodialysis clearance up to 170 mL/min may remove accumulated drug. Section 10. Do not use 10% as the lactic acidosis rate.

91. What is the chemical identity of metformin hydrochloride?
    - A biguanide. Chemical name N,N-dimethylimidodicarbonimidic diamide hydrochloride. Molecular formula C4H11N5 · HCl. Molecular weight 165.63. pKa 12.4. The pH of a 1% aqueous solution is 6.68. Freely soluble in water and practically insoluble in acetone, ether, and chloroform. A 500 mg tablet contains 389.93 mg of metformin base. Section 11.

92. Which inactive ingredients differ between the 500 mg XR tablet and the 750 mg XR tablet?
    - Both contain hypromellose, sodium carboxymethyl cellulose, and magnesium stearate. The 500 mg XR tablet also contains microcrystalline cellulose. The 750 mg XR tablet also contains iron oxide pigment red and does not list microcrystalline cellulose. Section 11. Immediate-release tablets instead use povidone and magnesium stearate, with a hypromellose coating, plus polyethylene glycol on the 1000 mg tablet.

93. Which tablet is debossed BMS 6064, and which is BMS 6060?
    - BMS 6064 is the 750 mg extended-release tablet. BMS 6060 is the 500 mg immediate-release tablet. The other imprints are BMS 6070 (850 mg), BMS 6071 (1000 mg), and BMS 6063 (500 mg XR). Section 3.

94. A patient sees a soft mass in the stool that looks like the GLUCOPHAGE XR tablet. What does the label say that is?
    - Inactive ingredients may occasionally be eliminated in the feces as a soft mass that resembles the original tablet. Patient counseling. The tablet itself must still be swallowed whole and never crushed, cut, or chewed.

95. Is metformin an insulin secretagogue?
    - No. Insulin secretion remains unchanged. It lowers glucose by decreasing hepatic production, decreasing intestinal absorption, and increasing peripheral uptake and utilization. Section 12.1. Hypoglycemia is a combination warning with insulin or a secretagogue, not a monotherapy effect. Section 5.3.

96. Is metformin metabolized by the liver, and how is it eliminated?
    - No hepatic metabolism and no metabolites identified in humans. No biliary excretion. It is excreted unchanged in the urine. Plasma protein binding is negligible. It partitions into erythrocytes. Apparent volume of distribution after a single 850 mg dose averaged 654 ± 358 L. Section 12.3.

97. Did animal studies find tumors or a mutagenic effect?
    - No evidence of carcinogenicity in male or female mice, and no tumorigenic potential in male rats, at doses about 3 times the 2550 mg human dose on a body-surface basis. Female rats had an increased incidence of benign stromal uterine polyps at 900 mg/kg/day. Ames, mouse lymphoma, human lymphocyte chromosomal aberration, and in vivo mouse micronucleus tests were negative. Fertility of male and female rats was unaffected at 600 mg/kg/day, about 2 times the human dose. Section 13.1.

98. The patient leaflet lists feeling cold and a slow heartbeat. Does Section 5.1 use those as the definition of lactic acidosis?
    - No. Section 5.1 defines it with the lactate, anion gap, lactate:pyruvate ratio, and metformin level, and names malaise, myalgias, abdominal pain, respiratory distress, somnolence, and, when severe, hypotension and resistant bradyarrhythmias. The leaflet’s extra symptoms are counseling text in the same PDF. Both can be cited. The lab definition should not be replaced by the leaflet.

99. The cleaned renal section says to assess renal function “periodically therapetic.” What should the answer use?
    - The word in that OCR line is garbage. Section 5.1 says to obtain an eGFR before starting and at least annually, and more often in patients at risk, including the elderly. Somnolence in Section 5.1 should not be copied from a highlights misspelling, and the metformin unit is mcg/mL.

100. Which tablet is imprinted BMS 6064: the 500 mg, the 850 mg, the 1000 mg, or the 500 mg XR?
    - None of those. BMS 6064 is the 750 mg extended-release tablet. This question piles digit-bearing strength tokens in front of the imprint so a five-keyword lookup can lock onto 500, 850, and 1000 and miss 6064.

101. Has metformin hydrochloride extended-release been established in patients younger than 10, or from 10 to 16?
    - Neither. GLUCOPHAGE XR safety and effectiveness have not been established in pediatric patients. Immediate-release GLUCOPHAGE is established for ages 10 to 16 and is not established under 10. Sections 8.4 and 2.2. The pediatric trial must not be copied onto XR.

102. Is hepatic impairment a contraindication, the way severe renal impairment is?
    - No. Section 4 lists three contraindications: eGFR below 30, hypersensitivity to metformin, and acute or chronic metabolic acidosis including diabetic ketoacidosis, with or without coma. Hepatic impairment is “not recommended,” Section 8.7. Heart failure is a contrast-hold and a hypoxic-state warning, not a Section 4 contraindication.

103. A 70-year-old who drinks heavily is already taking GLUCOPHAGE, has an eGFR of 38, and is about to receive intra-arterial iodinated contrast. Which separate instructions apply?
    - Contrast: stop at the time of the procedure or before it. Any one of eGFR 30 to 60, alcoholism, or intra-arterial injection is enough, and this patient has all three. Recheck eGFR 48 hours later and restart only if renal function is stable. Section 2.4.
    - Already on therapy at eGFR 38: assess benefit and risk of continuing, because eGFR is below 45. Stop if it falls below 30. Do not treat 38 as if it were already the contraindication threshold. Section 2.3.
    - Age 65 or older: assess renal function more frequently. Section 5.1.
    - Alcohol: warn against excessive intake, because alcohol potentiates the lactate effect. Section 7.
    - A single stored association among lactic acidosis, renal impairment, and hepatic impairment does not cover this. The four instructions have to stay separate.
