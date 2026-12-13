// Normalizes backend API response shapes into the UI's expected interface shapes.

import type {
  BackendMatch,
  BackendSubgraphNode,
  BackendSubgraphLink,
  BackendChunk,
} from "./api";
import { displayCharRange, tailIsFragment } from "./provenance";

// ─── UI types ──────────────────────────────────────────────────

export type NodeType = "patient" | "condition" | "medication" | "lab" | "trial" | "relation";

export interface ProvenanceSpan {
  text: string;
  conf: number;
}

export interface ProvenanceSource {
  source: string;
  charRange: string;
  page: string;
  conf: number;
  documentSha256?: string;
  extractor?: string;
  preText: string;
  spans: Array<{ highlight: ProvenanceSpan; after: string }>;
}

export interface TrialResult {
  id: string | number;
  nct: string;
  title: string;
  phase: string;
  sponsor: string;
  enrollmentStatus: string;
  matchScore: number;
  strategy: string;
  matchedCriteria: string[];
  source: string;
  location: string;
  snippet: string;
  provenances: ProvenanceSource[];
}

export interface GraphNode {
  id: string;
  label: string;
  sublabel?: string;
  type: NodeType;
  x: number;
  y: number;
  nctId?: string;
}

export interface GraphEdge {
  from: string;
  to: string;
  label: string;
}

export interface OcrBox {
  top: number;
  left: number;
  width: number;
  height: number;
  label: string;
  conf: "high" | "medium" | "low";
}

export interface UIChunkEntity {
  text: string;
  type: "medication" | "condition" | "measurement" | "protocol";
}

export interface UIChunk {
  id: number;
  charRange: [number, number];
  page: number;
  tokenCount: number;
  text: string;
  entities: UIChunkEntity[];
}

// ─── KG layout helper ─────────────────────────────────────────

function circularLayout(count: number, index: number): { x: number; y: number } {
  if (count === 1) return { x: 230, y: 217 };
  const cx = 230;
  const cy = 200;
  const r = Math.min(160, 60 + count * 18);
  const angle = (2 * Math.PI * index) / count - Math.PI / 2;
  return {
    x: Math.round(cx + r * Math.cos(angle)),
    y: Math.round(cy + r * Math.sin(angle)),
  };
}

// ─── Result adapter (BackendMatch from /api/match) ─────────────

function adaptMatchProvenance(match: BackendMatch): ProvenanceSource {
  return {
    source: match.source,
    charRange: displayCharRange(match.charStart, match.charEnd, match.content),
    page: String(match.pageNumber ?? 1),
    conf: match.score,
    documentSha256: match.documentSha256,
    extractor: match.extractor,
    preText: "",
    spans: [
      {
        highlight: {
          text: match.content,
          conf: match.score,
        },
        after: "",
      },
    ],
  };
}

export function adaptResult(match: BackendMatch, index: number): TrialResult {
  const nct = `CHUNK-${match.chunkIndex}`;
  // Extract a title from context breadcrumb or fall back to content prefix
  const title = match.context
    ? match.context.replace(/^Context:\s*/i, "").replace(/\n+.*$/s, "").trim()
    : match.content.slice(0, 100).trimEnd();

  return {
    id: index,
    nct,
    title: title || `Result ${index + 1}`,
    phase: "N/A",
    sponsor: "N/A",
    enrollmentStatus: "N/A",
    matchScore: match.score,
    strategy: "GraphRAG + Dense",
    matchedCriteria: match.evidence.map((e) => `${e.head} → ${e.tail}`),
    source: match.source,
    location: match.source,
    snippet: match.content,
    provenances: [adaptMatchProvenance(match)],
  };
}

// ─── KG adapter: build graph from match evidence + graphFacts ──

const GRAPH_FACT_RE = /^(.+?)\s+--\[(.+?)\]-->\s+(.+)$/;

const ENTITY_TYPE_MAP: Record<string, NodeType> = {
  Condition: "condition",
  Symptom: "condition",
  Medication: "medication",
  Biomarker: "lab",
  DiagnosticTest: "lab",
  Procedure: "lab",
};

function displayNodeType(entityType: string | undefined): NodeType {
  if (!entityType) return "relation";
  return ENTITY_TYPE_MAP[entityType] ?? "relation";
}

function ensureNode(
  nodeMap: Map<string, GraphNode>,
  id: string,
  entityType: string | undefined,
): void {
  const type = displayNodeType(entityType);
  const existing = nodeMap.get(id);
  if (existing) {
    if (existing.type === "relation" && type !== "relation") existing.type = type;
    return;
  }
  nodeMap.set(id, {
    id,
    label: id,
    type,
    x: 0,
    y: 0,
  });
}

export function adaptGraphFromMatch(
  graphFacts: string[],
  matches: BackendMatch[],
  nodeTypes: Record<string, string> = {},
): { nodes: GraphNode[]; edges: GraphEdge[] } {
  const nodeMap = new Map<string, GraphNode>();
  const edgeSet = new Set<string>();
  const edges: GraphEdge[] = [];

  function addEdge(from: string, to: string, label: string) {
    ensureNode(nodeMap, from, nodeTypes[from]);
    ensureNode(nodeMap, to, nodeTypes[to]);
    const key = `${from}|${to}|${label}`;
    if (!edgeSet.has(key)) {
      edgeSet.add(key);
      edges.push({ from, to, label });
    }
  }

  // Parse graphFacts strings: "head --[relation]--> tail"
  for (const fact of graphFacts) {
    const m = GRAPH_FACT_RE.exec(fact.trim());
    if (!m) continue;
    addEdge(m[1].trim(), m[3].trim(), m[2].trim());
  }

  // Supplement with inline evidence triplets
  for (const match of matches) {
    for (const ev of match.evidence) {
      addEdge(ev.head, ev.tail, ev.relation);
    }
  }

  const nodes = [...nodeMap.values()];
  nodes.forEach((n, i) => {
    const pos = circularLayout(nodes.length, i);
    n.x = pos.x;
    n.y = pos.y;
  });

  return { nodes, edges };
}

const PROVENANCE_EDGE_LIMIT = 6;

const GRAPH_RELATIONS = new Set([
  "TREATS",
  "CONTRAINDICATED_FOR",
  "CAUSES",
  "PREVENTS",
  "INHIBITS",
  "INTERACTS_WITH",
  "PREDICTS",
  "MEASURED_BY",
  "ASSOCIATED_WITH",
  "REDUCES",
  "INCREASES",
  "DIVERGES_FROM",
  "DEFINED_BY",
]);

function canonicalRelation(label: string): string | null {
  const normalized = label.trim().toUpperCase().replace(/[\s-]+/g, "_").replace(/_+/g, "_");
  return GRAPH_RELATIONS.has(normalized) ? normalized : null;
}

const WEAK_QUERY_WORDS = new Set([
  "what", "which", "does", "with", "from", "that", "this", "have", "used", "use",
  "part", "dose", "study", "schedule", "about", "their", "each", "into", "when",
]);

const GENERIC_ENTITIES = new Set([
  "SUBJECT", "SUBJECTS", "PATIENT", "PATIENTS", "STUDY", "STUDIES",
  "TREATMENT", "THERAPY", "DOSE", "DOSING", "SCHEDULE", "PART",
  "COHORT", "ARM", "RESPONSE", "PARTICIPANT", "PARTICIPANTS",
]);

function provenanceTokens(query: string): string[] {
  return query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => (
      !WEAK_QUERY_WORDS.has(token)
      && (token.length >= 4 || (token.length >= 3 && /\d/.test(token)))
    ));
}

function isMeasuredValue(name: string): boolean {
  const trimmed = name.trim();
  return /^\d/.test(trimmed) && trimmed.split(/\s+/).length === 1;
}

const VAGUE_WORDS = new Set([
  "MEDICINE", "MEDICATION", "MEDICINES", "TEST", "TESTS", "CHECK", "CHECKUP",
  "OR", "AND", "YOUR", "THE", "PEOPLE", "PERSON",
]);

function entityIsGeneric(name: string): boolean {
  if (isMeasuredValue(name)) return false;
  if (GENERIC_ENTITIES.has(name.trim().toUpperCase())) return true;
  const words = name.toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean);
  return words.length > 0 && words.every((word) => VAGUE_WORDS.has(word) || word.length <= 2);
}

function initials(name: string): string {
  return name.trim().toUpperCase().split(/\s+/).map((word) => word[0] ?? "").join("");
}

function isAliasPair(left: string, right: string): boolean {
  const a = left.trim().toUpperCase();
  const b = right.trim().toUpperCase();
  if (!a || !b || a === b) return false;
  return initials(a) === b || initials(b) === a;
}

function tokenHits(name: string, tokens: string[]): number {
  const upper = name.toUpperCase();
  const words = new Set(upper.split(/[^A-Z0-9]+/).filter(Boolean));
  return tokens.reduce((best, token) => {
    const probe = token.toUpperCase();
    if (!upper.includes(probe)) return best;
    // A1C is the question even when a longer word such as "diabetes" also matches.
    const focus = /\d/.test(probe) ? 100 : 0;
    const exact = words.has(probe) ? 50 : 0;
    return Math.max(best, focus + exact + probe.length);
  }, 0);
}

/**
 * Keep one readable star: the entity the question names, then its most
 * specific relationships. Repeated chunk-level triples and generic tails
 * such as SUBJECTS are left out.
 */
export function focusProvenanceGraph(
  graph: { nodes: GraphNode[]; edges: GraphEdge[] },
  query: string,
): { nodes: GraphNode[]; edges: GraphEdge[] } {
  const tokens = provenanceTokens(query);
  const seen = new Set<string>();
  const unique = graph.edges.flatMap((edge) => {
    const relation = canonicalRelation(edge.label);
    if (relation === null) return [];
    const normalized = relation === edge.label ? edge : { ...edge, label: relation };
    const key = `${normalized.from}|${normalized.label}|${normalized.to}`.toUpperCase();
    if (seen.has(key)) return [];
    if (normalized.from.trim().toUpperCase() === normalized.to.trim().toUpperCase()) return [];
    if (tailIsFragment(normalized.to) && !isMeasuredValue(normalized.to)) return [];
    if (entityIsGeneric(normalized.from) || entityIsGeneric(normalized.to)) return [];
    if (isAliasPair(normalized.from, normalized.to)) return [];
    seen.add(key);
    return [normalized];
  });
  if (unique.length === 0) return { nodes: [], edges: [] };

  const byPair = new Map<string, { edge: GraphEdge; score: number }>();
  for (const edge of unique) {
    const pair = [edge.from, edge.to].map((name) => name.toUpperCase()).sort().join("|");
    const score = Math.max(tokenHits(edge.from, tokens), tokenHits(edge.to, tokens));
    const current = byPair.get(pair);
    if (!current || score > current.score) byPair.set(pair, { edge, score });
  }
  const rankedAll = [...byPair.values()].sort((a, b) => b.score - a.score);
  const stronger = rankedAll.filter((item) => canonicalRelation(item.edge.label) !== "ASSOCIATED_WITH");
  const ranked = stronger.length > 0 ? stronger : rankedAll;
  if (ranked.length === 0 || ranked[0].score === 0) return { nodes: [], edges: [] };

  const kept: GraphEdge[] = [];
  const touched = new Set<string>();
  const goalEdges = ranked.filter((item) => (
    isMeasuredValue(item.edge.from) || isMeasuredValue(item.edge.to)
  ));
  if (goalEdges.length > 0) {
    const covered = new Set<string>();
    const ordered = [...goalEdges].sort((a, b) => {
      const exact = (item: { edge: GraphEdge }) => {
        const names = [item.edge.from, item.edge.to].map((name) => name.toUpperCase());
        return names.some((name) => tokens.some((token) => name === token.toUpperCase())) ? 1 : 0;
      };
      return exact(b) - exact(a) || b.score - a.score;
    });
    for (const item of ordered) {
      if (kept.length >= PROVENANCE_EDGE_LIMIT) break;
      const hits = tokens.filter((token) => (
        item.edge.from.toUpperCase().includes(token.toUpperCase())
        || item.edge.to.toUpperCase().includes(token.toUpperCase())
      ));
      if (hits.length === 0 || hits.every((token) => covered.has(token))) continue;
      kept.push(item.edge);
      hits.forEach((token) => covered.add(token));
      touched.add(item.edge.from);
      touched.add(item.edge.to);
    }
  }
  if (kept.length === 0) {
  const seed = ranked[0];
  kept.push(seed.edge);
  touched.add(seed.edge.from);
  touched.add(seed.edge.to);
  for (const item of ranked) {
    if (kept.length >= PROVENANCE_EDGE_LIMIT) break;
    if (kept.includes(item.edge)) continue;
    const fromHit = tokenHits(item.edge.from, tokens) > 0;
    const toHit = tokenHits(item.edge.to, tokens) > 0;
    const fromKnown = touched.has(item.edge.from);
    const toKnown = touched.has(item.edge.to);
    if (fromKnown && toKnown) {
      kept.push(item.edge);
      continue;
    }
    if (fromKnown && toHit) {
      kept.push(item.edge);
      touched.add(item.edge.to);
      continue;
    }
    if (toKnown && fromHit) {
      kept.push(item.edge);
      touched.add(item.edge.from);
    }
  }
  }

  const anchorId = [...touched].sort((a, b) => tokenHits(b, tokens) - tokenHits(a, tokens))[0];
  const byId = new Map(graph.nodes.map((node) => [node.id, node]));
  const neighbors = [...touched].filter((id) => id !== anchorId);
  const nodes = [...touched].map((id) => {
    const existing = byId.get(id);
    const pos = id === anchorId
      ? { x: 230, y: 200 }
      : circularLayout(neighbors.length, neighbors.indexOf(id));
    return {
      id,
      label: existing?.label ?? id,
      type: existing?.type ?? "relation",
      x: pos.x,
      y: pos.y,
      nctId: existing?.nctId,
    };
  });

  return { nodes, edges: kept };
}

// ─── Subgraph adapter (GET /api/debug/subgraph/{entity}) ───────

export function adaptSubgraphNode(
  node: BackendSubgraphNode,
  index: number,
  total: number
): GraphNode {
  const { x, y } = circularLayout(total, index);
  // tier 1 = the queried root entity, tier 2 = 1-hop neighbours
  const type: NodeType = node.tier === 1 ? "condition" : "medication";
  return {
    id: node.id,
    // node.id is the entity name (e.g. "HEPARIN"); node.label is the Neo4j
    // label type (always "Entity" in this schema) — display the name, not the type.
    label: node.id,
    type,
    x,
    y,
  };
}

export function adaptSubgraphLink(link: BackendSubgraphLink): GraphEdge {
  return { from: link.source, to: link.target, label: link.relation };
}

// ─── Chunk adapter ────────────────────────────────────────────

export function adaptChunk(chunk: BackendChunk, index: number): UIChunk {
  const charCount = chunk.char_end - chunk.char_start;
  return {
    id: index + 1,
    charRange: [chunk.char_start, chunk.char_end],
    page: chunk.page_number ?? 1,
    tokenCount: Math.round(charCount / 4), // rough 1 token ≈ 4 chars
    text: chunk.content,
    entities: [],
  };
}
