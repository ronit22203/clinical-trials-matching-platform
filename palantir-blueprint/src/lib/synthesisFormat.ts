// Turns model markdown into structured text. Markers are not left in the output.

export type Inline =
  | { type: "text"; text: string }
  | { type: "bold"; text: string }
  | { type: "underline"; text: string }
  | { type: "italic"; text: string }
  | { type: "code"; text: string };

export type SynthesisBlock =
  | { type: "heading"; level: 1 | 2 | 3; inlines: Inline[] }
  | { type: "paragraph"; inlines: Inline[] }
  | { type: "list"; ordered: boolean; items: Inline[][] }
  | { type: "table"; header: Inline[][]; rows: Inline[][][] };

const HEADING = /^(#{1,3})\s+(.*)$/;
const BULLET = /^[-*]\s+(.*)$/;
const ORDERED = /^\d+\.\s+(.*)$/;
const TABLE_RULE = /^:?-+:?$/;

function splitTableRow(line: string): string[] | null {
  const trimmed = line.trim();
  if (!trimmed.includes("|")) return null;
  let body = trimmed;
  if (body.startsWith("|")) body = body.slice(1);
  if (body.endsWith("|")) body = body.slice(0, -1);
  const cells = body.split("|").map((cell) => cell.trim());
  if (cells.length < 2) return null;
  return cells;
}

function isSeparatorRow(line: string): boolean {
  const cells = splitTableRow(line);
  return cells !== null && cells.every((cell) => TABLE_RULE.test(cell));
}

function isBoundary(source: string, index: number): boolean {
  if (index < 0 || index >= source.length) return true;
  return /[\s([{"'.,;:!?)\]]/.test(source[index]);
}

function pushInline(inlines: Inline[], type: Exclude<Inline["type"], "text">, text: string) {
  if (text.length === 0) return;
  if (type === "bold") inlines.push({ type, text });
  else if (type === "underline") inlines.push({ type, text });
  else if (type === "italic") inlines.push({ type, text });
  else inlines.push({ type, text });
}

/** Inline markers. An unclosed marker styles the rest of the line. */
export function parseInlines(input: string): Inline[] {
  const inlines: Inline[] = [];
  let buffer = "";
  let index = 0;

  const flush = () => {
    if (buffer.length === 0) return;
    inlines.push({ type: "text", text: buffer });
    buffer = "";
  };

  const takeWrapped = (
    marker: string,
    type: Exclude<Inline["type"], "text">,
  ): boolean => {
    if (!input.startsWith(marker, index)) return false;
    if (marker.length === 1 && !isBoundary(input, index - 1)) return false;
    const close = input.indexOf(marker, index + marker.length);
    const closed = close !== -1 && (marker.length > 1 || isBoundary(input, close + marker.length));
    flush();
    if (!closed) {
      pushInline(inlines, type, input.slice(index + marker.length));
      index = input.length;
      return true;
    }
    pushInline(inlines, type, input.slice(index + marker.length, close));
    index = close + marker.length;
    return true;
  };

  while (index < input.length) {
    if (takeWrapped("**", "bold")) continue;
    if (takeWrapped("__", "underline")) continue;
    if (takeWrapped("`", "code")) continue;
    if (takeWrapped("*", "italic")) continue;
    if (takeWrapped("_", "italic")) continue;
    buffer += input[index];
    index += 1;
  }
  flush();
  return inlines;
}

export function parseSynthesis(source: string): SynthesisBlock[] {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const blocks: SynthesisBlock[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index];
    if (line.trim().length === 0) {
      index += 1;
      continue;
    }

    const heading = HEADING.exec(line);
    if (heading) {
      const level = heading[1].length as 1 | 2 | 3;
      blocks.push({ type: "heading", level, inlines: parseInlines(heading[2]) });
      index += 1;
      continue;
    }

    const bullet = BULLET.exec(line);
    if (bullet) {
      const items: Inline[][] = [];
      while (index < lines.length) {
        const item = BULLET.exec(lines[index]);
        if (!item) break;
        items.push(parseInlines(item[1]));
        index += 1;
      }
      blocks.push({ type: "list", ordered: false, items });
      continue;
    }

    const ordered = ORDERED.exec(line);
    if (ordered) {
      const items: Inline[][] = [];
      while (index < lines.length) {
        const item = ORDERED.exec(lines[index]);
        if (!item) break;
        items.push(parseInlines(item[1]));
        index += 1;
      }
      blocks.push({ type: "list", ordered: true, items });
      continue;
    }

    const headerCells = splitTableRow(line);
    if (headerCells && index + 1 < lines.length && isSeparatorRow(lines[index + 1])) {
      const header = headerCells.map((cell) => parseInlines(cell));
      index += 2;
      const rows: Inline[][][] = [];
      while (index < lines.length) {
        const next = lines[index];
        if (next.trim().length === 0 || isSeparatorRow(next)) break;
        const row = splitTableRow(next);
        if (!row) break;
        rows.push(row.map((cell) => parseInlines(cell)));
        index += 1;
      }
      blocks.push({ type: "table", header, rows });
      continue;
    }

    blocks.push({ type: "paragraph", inlines: parseInlines(line) });
    index += 1;
  }

  return blocks;
}
