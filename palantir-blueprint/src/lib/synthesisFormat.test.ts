import { describe, expect, it } from "vitest";
import { parseSynthesis, type Inline, type SynthesisBlock } from "./synthesisFormat";

function visibleText(blocks: SynthesisBlock[]): string {
  const parts: string[] = [];
  const walk = (inlines: Inline[]) => {
    for (const inline of inlines) parts.push(inline.text);
  };
  for (const block of blocks) {
    if (block.type === "list") block.items.forEach(walk);
    else walk(block.inlines);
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
