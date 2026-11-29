import { describe, expect, it } from "vitest";
import { parseSynthesis, type Inline, type SynthesisBlock } from "./synthesisFormat";

function visibleText(blocks: SynthesisBlock[]): string {
  const parts: string[] = [];
  const walk = (inlines: Inline[]) => {
    for (const inline of inlines) parts.push(inline.text);
  };
  for (const block of blocks) {
    if (block.type === "list") block.items.forEach(walk);
    else if (block.type === "table") {
      block.header.forEach(walk);
      block.rows.forEach((row) => row.forEach(walk));
    } else walk(block.inlines);
  }
  return parts.join(" ");
}

describe("parseSynthesis", () => {
  it("turns markdown markers into headings, lists, bold, and underline", () => {
    const blocks = parseSynthesis([
      "# Findings",
      "- Dose is **3 mg/kg**",
      "Given every __cycle__.",
    ].join("\n"));

    expect(blocks[0]).toMatchObject({
      type: "heading",
      level: 1,
      inlines: [{ type: "text", text: "Findings" }],
    });
    expect(blocks[1]).toMatchObject({
      type: "list",
      ordered: false,
      items: [[
        { type: "text", text: "Dose is " },
        { type: "bold", text: "3 mg/kg" },
      ]],
    });
    expect(blocks[2]).toMatchObject({
      type: "paragraph",
      inlines: [
        { type: "text", text: "Given every " },
        { type: "underline", text: "cycle" },
        { type: "text", text: "." },
      ],
    });

    const text = visibleText(blocks);
    expect(text).not.toContain("**");
    expect(text).not.toContain("__");
    expect(text).not.toContain("#");
  });

  it("turns a pipe table into header cells and rows", () => {
    const blocks = parseSynthesis([
      "Sequence A — [Evidence 1] (higher retrieval score, 0.7946):",
      "| Step | Action if BP still high after 30 days |",
      "|---|---|",
      "| 2 | Add **Telmisartan** 40 mg |",
      "| 3 | Increase Telmisartan to 80 mg |",
      "",
      "Supporting details from the same source.",
    ].join("\n"));

    expect(blocks[0]).toMatchObject({ type: "paragraph" });
    expect(blocks[1]).toMatchObject({
      type: "table",
      header: [
        [{ type: "text", text: "Step" }],
        [{ type: "text", text: "Action if BP still high after 30 days" }],
      ],
    });
    expect(blocks[1]).toMatchObject({
      type: "table",
      rows: [
        [
          [{ type: "text", text: "2" }],
          [
            { type: "text", text: "Add " },
            { type: "bold", text: "Telmisartan" },
            { type: "text", text: " 40 mg" },
          ],
        ],
        [
          [{ type: "text", text: "3" }],
          [{ type: "text", text: "Increase Telmisartan to 80 mg" }],
        ],
      ],
    });
    expect(blocks[2]).toMatchObject({ type: "paragraph" });
    expect(visibleText(blocks)).not.toContain("|");
    expect(visibleText(blocks)).not.toContain("---");
  });

  it("styles an unclosed marker through the end of the line", () => {
    const blocks = parseSynthesis("Part 1 uses **3 mg");
    expect(blocks[0]).toMatchObject({
      type: "paragraph",
      inlines: [
        { type: "text", text: "Part 1 uses " },
        { type: "bold", text: "3 mg" },
      ],
    });
  });
});
