// Display rules for cited passages, character offsets, and graph tails.

const MIN_CITATION_CHARS = 12;

export const CHAR_OFFSET_LABEL = "CHARS";

const FRAGMENT_TAILS = new Set([
  "IV", "IM", "SC", "PO", "SQ", "SL", "PR",
  "QD", "BID", "TID", "QID", "QW",
  "Q2W", "Q3W", "Q4W", "Q6W", "Q8W", "Q12W",
  "MG", "KG", "ML",
]);

/** Collapse a passage or OCR line so containment checks ignore spacing. */
export function normalizeCitationText(text: string): string {
  return text
    .replace(/^Context:[^\n]*\n+/i, "")
    .normalize("NFKC")
    .replace(/\s+/g, " ")
    .trim()
    .toLocaleLowerCase();
}

/**
 * A box matches only when its own text sits inside the retrieved passage.
 * Shared words such as "nivolumab" and "mg" are not enough.
 */
export function blockMatchesCitation(blockText: string, citation: string): boolean {
  const block = normalizeCitationText(blockText);
  const cited = normalizeCitationText(citation);
  if (block.length < MIN_CITATION_CHARS || cited.length === 0) return false;
  return cited.includes(block);
}

/**
 * Printed booklet page for a file page.
 * The NIDDK booklet's cover and contents occupy file pages 1–2, so printed
 * pages 1–16 are file pages 3–18. Other files keep the file page.
 */
export function bookletPage(source: string, pdfPage: number): number | null {
  const stem = source.split("/").pop()?.replace(/\.pdf$/i, "").toLowerCase();
  if (stem !== "niddk-4-steps-manage-your-diabetes") return null;
  if (!Number.isInteger(pdfPage) || pdfPage < 3 || pdfPage > 18) return null;
  return pdfPage - 2;
}

/** Body the offsets refer to, without the chunker's Context header. */
export function citedBody(content: string): string {
  const match = /^Context:[^\n]*\n\n([\s\S]*)$/.exec(content);
  return match ? match[1] : content;
}

/**
 * Character range that covers the cited body.
 * Stored ends are 2 characters longer when the chunker kept a trailing newline
 * pair that `.strip()` removed from the text.
 */
export function displayCharRange(
  charStart: number | null | undefined,
  charEnd: number | null | undefined,
  content: string,
): string {
  if (typeof charStart !== "number" || typeof charEnd !== "number") return "N/A";
  const bodyLength = citedBody(content).length;
  const span = charEnd - charStart;
  const end = span === bodyLength + 2 ? charStart + bodyLength : charEnd;
  return `${charStart}–${end}`;
}

/** Route and schedule tokens that are not graph entities. */
export function tailIsFragment(name: string): boolean {
  const upper = name.trim().toUpperCase();
  if (upper.length <= 2) return true;
  if (FRAGMENT_TAILS.has(upper)) return true;
  return /^Q\d+[WDH]$/.test(upper);
}
