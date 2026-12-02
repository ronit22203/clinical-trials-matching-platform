import { describe, expect, it } from "vitest";
import { focusProvenanceGraph } from "./adapters";
import {
  CHAR_OFFSET_LABEL,
  blockMatchesCitation,
  bookletPage,
  displayCharRange,
} from "./provenance";

const PART_1 = [
  "Context: Study Design",
  "",
  "Part 1 subjects receive nivolumab 3 mg/kg every 2 weeks during each 56-day cycle.",
].join("\n");

describe("citation highlighting", () => {
  it("lights a block only when its text is inside the retrieved passage", () => {
    const part1Block = "Part 1 subjects receive nivolumab 3 mg/kg every 2 weeks during each 56-day cycle.";
    const combinationArm = "Part 3 Arm A receives nivolumab 1 mg/kg combined with ipilimumab 3 mg/kg IV Q3W.";

    expect(blockMatchesCitation(part1Block, PART_1)).toBe(true);
    expect(blockMatchesCitation(combinationArm, PART_1)).toBe(false);
    expect(blockMatchesCitation("mg/kg", PART_1)).toBe(false);
  });
});

describe("booklet pages", () => {
  const source = "NIDDK-4-Steps-Manage-Your-Diabetes.pdf";

  it("subtracts the cover and contents from the file page", () => {
    expect(bookletPage(source, 9)).toBe(7);
    expect(bookletPage(source, 16)).toBe(14);
    expect(bookletPage(source, 17)).toBe(15);
  });

  it("leaves cover, contents, and back matter on the file page", () => {
    expect(bookletPage(source, 1)).toBeNull();
    expect(bookletPage(source, 2)).toBeNull();
    expect(bookletPage(source, 19)).toBeNull();
    expect(bookletPage(source, 20)).toBeNull();
    expect(bookletPage("other.pdf", 16)).toBeNull();
  });
});

describe("character offsets", () => {
  it("shows the body length when the stored span is 2 characters longer", () => {
    const body = "subjects receive nivolumab 3 mg/kg";
    const content = `Context: Study Design\n\n${body}`;

    expect(CHAR_OFFSET_LABEL).toBe("CHARS");
    expect(displayCharRange(3988, 3988 + body.length + 2, content)).toBe(`3988–${3988 + body.length}`);
    expect(displayCharRange(3988, 3988 + body.length, content)).toBe(`3988–${3988 + body.length}`);
  });
});

describe("provenance graph", () => {
  it("drops self-loops and route or schedule tails", () => {
    const focused = focusProvenanceGraph(
      {
        nodes: [],
        edges: [
          { from: "NIVOLUMAB", to: "IV", label: "TREATS" },
          { from: "NIVOLUMAB", to: "Q3W", label: "TREATS" },
          { from: "NIVOLUMAB", to: "NIVOLUMAB", label: "TREATS" },
          { from: "NIVOLUMAB", to: "ADVANCED MELANOMA", label: "TREATS" },
        ],
      },
      "What nivolumab dose does part 1 of the advanced melanoma study use?",
    );

    expect(focused.edges.map((edge) => edge.to)).toEqual(["ADVANCED MELANOMA"]);
    expect(focused.nodes.every((node) => node.sublabel === undefined)).toBe(true);
    expect(focused.nodes.filter((node) => node.x === 230 && node.y === 200)).toHaveLength(1);
  });

  it("drops a relation that is not one of the allowed verbs", () => {
    const focused = focusProvenanceGraph(
      {
        nodes: [],
        edges: [
          { from: "AMLODIPINE", to: "HIGH BLOOD PRESSURE", label: "TREATS" },
          { from: "AMLODIPINE", to: "STROKE", label: "PREVENTSS" },
          { from: "AMLODIPINE", to: "KIDNEY DAMAGE", label: "causes" },
        ],
      },
      "What does amlodipine do for high blood pressure?",
    );

    expect(focused.edges.map((edge) => edge.label)).toEqual(["TREATS"]);
    expect(focused.nodes.map((node) => node.label)).not.toContain("root");
  });

  it("drops an edge that names a generic endpoint such as TREATMENT", () => {
    const focused = focusProvenanceGraph(
      {
        nodes: [],
        edges: [
          { from: "TREATMENT", to: "HYPERTENSION", label: "TREATS" },
          { from: "AMLODIPINE", to: "HYPERTENSION", label: "TREATS" },
        ],
      },
      "What is the starting amlodipine dose for hypertension?",
    );

    expect(focused.edges).toEqual([
      { from: "AMLODIPINE", to: "HYPERTENSION", label: "TREATS" },
    ]);
  });

  it("keeps the dosing fact instead of the blood-pressure neighborhood", () => {
    const focused = focusProvenanceGraph(
      {
        nodes: [],
        edges: [
          { from: "HIGH BLOOD PRESSURE", to: "STROKE", label: "PREVENTS" },
          { from: "HIGH BLOOD PRESSURE", to: "STROKE", label: "CAUSES" },
          { from: "HIGH BLOOD PRESSURE", to: "HEART ATTACK", label: "PREVENTS" },
          { from: "HIGH BLOOD PRESSURE", to: "KIDNEY DAMAGE", label: "CAUSES" },
          { from: "HIGH BLOOD PRESSURE", to: "OTHER HEALTH PROBLEMS", label: "CAUSES" },
          { from: "AMLODIPINE", to: "TELMISARTAN", label: "TREATS" },
        ],
      },
      "If blood pressure stays high on the Maharashtra protocol, what are the later drug steps after amlodipine 5 mg?",
    );

    expect(focused.edges).toEqual([
      { from: "AMLODIPINE", to: "TELMISARTAN", label: "TREATS" },
    ]);
  });

  it("draws the numeric goals instead of the diabetes heading star", () => {
    const focused = focusProvenanceGraph(
      {
        nodes: [],
        edges: [
          { from: "DIABETES", to: "LIFELONG", label: "TREATS" },
          { from: "DIABETES", to: "DIABETES ABCS", label: "TREATS" },
          { from: "DIABETES", to: "LIVE WITH DIABETES", label: "TREATS" },
          { from: "A1C", to: "YOUR", label: "MEASURED_BY" },
          { from: "A1C", to: "7", label: "MEASURED_BY" },
          { from: "BLOOD PRESSURE", to: "140/90", label: "MEASURED_BY" },
          { from: "HIGH BLOOD PRESSURE", to: "STROKE", label: "CAUSES" },
        ],
      },
      "What A1C goal does the booklet give for many people with diabetes, and what blood pressure goal does it give for most people?",
    );

    expect(focused.edges).toEqual([
      { from: "A1C", to: "7", label: "MEASURED_BY" },
      { from: "BLOOD PRESSURE", to: "140/90", label: "MEASURED_BY" },
    ]);
  });
});
