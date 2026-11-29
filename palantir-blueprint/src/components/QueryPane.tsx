import {
  Button,
  Callout,
  Card,
  Classes,
  Divider,
  Elevation,
  Icon,
  InputGroup,
  Intent,
  NonIdealState,
  Popover,
  Pre,
  Tag,
} from "@blueprintjs/core";
import { useEffect, useRef, useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import "react-pdf/dist/Page/AnnotationLayer.css";
import "react-pdf/dist/Page/TextLayer.css";
import type { ProvenanceSource, TrialResult } from "../lib/adapters";
import { CHAR_OFFSET_LABEL, blockMatchesCitation } from "../lib/provenance";
import { parseSynthesis, type Inline } from "../lib/synthesisFormat";
import { ApiError, fetchPdfObjectUrl, fetchSourcePageLayout } from "../lib/api";
import type { SourcePageLayout } from "../lib/api";
import { useQueryPoll } from "../lib/useQueryPoll";
import type { ActiveDocumentContext } from "../lib/api";
import KnowledgeGraph from "./KnowledgeGraph";

// Configure PDF.js worker (served from node_modules via Vite's new URL() bundling)
pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url,
).toString();

// ─── Types ────────────────────────────────────────────────────

type DetailPane = "provenance" | "graph";

const DEMO_QUERIES = [
  "In the Maharashtra hypertension protocol, what is the starting drug and dose, and when is blood pressure checked again?",
  "If blood pressure stays high on the Maharashtra protocol, what are the later drug steps after amlodipine 5 mg?",
  "What does the Maharashtra protocol say to do if systolic blood pressure is 180 or higher?",
];

const FILTER_OPTIONS = {
  phase: ["Phase 2", "Phase 3", "N/A"],
  status: ["Recruiting", "Active, not recruiting", "Completed"],
  strategy: ["BM25 + Dense", "Dense", "BM25"],
};

// ─── Helpers ──────────────────────────────────────────────────

function pdfUnavailableMessage(message: string): string {
  if (/404|not found|missing pdf/i.test(message)) {
    return "The hosted demo does not serve protocol PDFs. The citation text above is the retrieved evidence.";
  }
  return message;
}

function enrollmentIntent(status: string): Intent {
  if (status === "Recruiting") return Intent.SUCCESS;
  if (status === "Completed") return Intent.NONE;
  return Intent.WARNING;
}

// ─── Sub-components ───────────────────────────────────────────

function escapeHtml(text: string): string {
  return text.replace(
    /[&<>"']/g,
    (character) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      "\"": "&quot;",
      "'": "&#039;",
    })[character] ?? character,
  );
}

function renderInlines(inlines: Inline[]) {
  return inlines.map((inline, index) => {
    if (inline.type === "bold") {
      return <strong key={index} className="synthesis-highlight">{inline.text}</strong>;
    }
    if (inline.type === "underline") {
      return <span key={index} className="synthesis-underline">{inline.text}</span>;
    }
    if (inline.type === "italic") {
      return <em key={index}>{inline.text}</em>;
    }
    if (inline.type === "code") {
      return <code key={index} className="synthesis-code">{inline.text}</code>;
    }
    return <span key={index}>{inline.text}</span>;
  });
}

function SynthesisDocument({ source, streaming }: { source: string; streaming: boolean }) {
  const blocks = parseSynthesis(source);
  const cursor = streaming ? <span className="synthesis-cursor" aria-hidden="true">▌</span> : null;
  if (blocks.length === 0) return cursor;
  return (
    <div className="synthesis-doc">
      {blocks.map((block, index) => {
        const isLast = index === blocks.length - 1;
        if (block.type === "heading") {
          return (
            <p key={index} className={`synthesis-heading synthesis-heading--${block.level}`}>
              {renderInlines(block.inlines)}
              {isLast ? cursor : null}
            </p>
          );
        }
        if (block.type === "list") {
          const Tag = block.ordered ? "ol" : "ul";
          return (
            <Tag key={index} className="synthesis-list">
              {block.items.map((item, itemIndex) => (
                <li key={itemIndex}>
                  {renderInlines(item)}
                  {isLast && itemIndex === block.items.length - 1 ? cursor : null}
                </li>
              ))}
            </Tag>
          );
        }
        if (block.type === "table") {
          const lastRow = block.rows.length - 1;
          return (
            <div key={index} className="synthesis-table-wrap">
              <table className="synthesis-table">
                <thead>
                  <tr>
                    {block.header.map((cell, cellIndex) => (
                      <th key={cellIndex} scope="col">
                        {renderInlines(cell)}
                        {isLast && block.rows.length === 0 && cellIndex === block.header.length - 1 ? cursor : null}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {block.rows.map((row, rowIndex) => (
                    <tr key={rowIndex}>
                      {row.map((cell, cellIndex) => (
                        <td key={cellIndex}>
                          {renderInlines(cell)}
                          {isLast && rowIndex === lastRow && cellIndex === row.length - 1 ? cursor : null}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
        return (
          <p key={index} className="synthesis-paragraph">
            {renderInlines(block.inlines)}
            {isLast ? cursor : null}
          </p>
        );
      })}
    </div>
  );
}

function DetailPaneHeader({
  pane,
  label,
  maximized,
  collapsed,
  onToggleMaximize,
  onToggleCollapse,
}: {
  pane: DetailPane;
  label: string;
  maximized: boolean;
  collapsed: boolean;
  onToggleMaximize: () => void;
  onToggleCollapse: () => void;
}) {
  const maximizeAction = maximized ? "Restore" : "Maximize";
  const collapseAction = collapsed ? "Expand" : "Collapse";
  return (
    <div className="query-detail-header">
      <span id={`${pane}-detail-heading`} className="section-label">{label}</span>
      <div className="query-detail-header-actions">
        <Button
          id={`${pane}-pane-collapse`}
          className="query-detail-expand"
          minimal
          small
          icon={collapsed ? "chevron-up" : "chevron-down"}
          aria-controls={`${pane}-detail-pane`}
          aria-expanded={!collapsed}
          aria-label={`${collapseAction} ${label.toLocaleLowerCase()} pane`}
          title={`${collapseAction} ${label.toLocaleLowerCase()} pane`}
          onClick={onToggleCollapse}
        />
        <Button
          id={`${pane}-pane-toggle`}
          className="query-detail-expand"
          minimal
          small
          icon={maximized ? "minimize" : "maximize"}
          aria-controls={`${pane}-detail-pane`}
          aria-expanded={maximized}
          aria-label={`${maximizeAction} ${label.toLocaleLowerCase()} pane`}
          title={`${maximizeAction} ${label.toLocaleLowerCase()} pane`}
          onClick={onToggleMaximize}
        />
      </div>
    </div>
  );
}

function blocksForHighlight(layout: SourcePageLayout | null, highlightText: string) {
  if (!layout || layout.width <= 0 || layout.height <= 0) return [];
  return layout.blocks.filter((block) => blockMatchesCitation(block.text, highlightText));
}

/** Inline PDF page viewer with matched text-layer and OCR-box highlighting. */
function PdfViewer({ source, page, highlightText }: { source: string; page: number; highlightText: string }) {
  const [numPages, setNumPages] = useState<number | null>(null);
  const [currentPage, setPage] = useState(page);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [layout, setLayout] = useState<SourcePageLayout | null>(null);
  const [viewerWidth, setViewerWidth] = useState<number | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  function renderPdfText({ str }: { str: string }): string {
    const escaped = escapeHtml(str);
    if (currentPage !== page || !blockMatchesCitation(str, highlightText)) return escaped;
    return `<mark class="pdf-chunk-highlight">${escaped}</mark>`;
  }

  useEffect(() => {
    const ctrl = new AbortController();
    let objectUrl: string | null = null;
    setFileUrl(null);
    setLoadError(null);
    setLayout(null);
    fetchPdfObjectUrl(source, ctrl.signal)
      .then((url) => {
        if (ctrl.signal.aborted) {
          URL.revokeObjectURL(url);
          return;
        }
        objectUrl = url;
        setFileUrl(url);
      })
      .catch((err: unknown) => {
        if (ctrl.signal.aborted) return;
        if (err instanceof ApiError && err.status === 404) {
          setLoadError("This protocol PDF is not on the server. The highlighted citation above is the retrieved evidence.");
          return;
        }
        setLoadError(err instanceof Error ? pdfUnavailableMessage(err.message) : "PDF unavailable");
      });
    fetchSourcePageLayout(source, page, ctrl.signal)
      .then((next) => {
        if (!ctrl.signal.aborted) setLayout(next);
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setLayout(null);
      });
    return () => {
      ctrl.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [source, page]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const updateWidth = () => {
      const nextWidth = Math.floor(container.clientWidth);
      if (nextWidth > 0) setViewerWidth(nextWidth);
    };

    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  const highlightBlocks = currentPage === page ? blocksForHighlight(layout, highlightText) : [];

  return (
    <div ref={containerRef} className="pdf-viewer-container">
      {loadError ? (
        <div className="pdf-viewer-error">PDF unavailable — {loadError}</div>
      ) : !fileUrl ? (
        <div className="pdf-viewer-error">Loading PDF…</div>
      ) : (
        <>
          <Document
            file={fileUrl}
            onLoadSuccess={({ numPages: n }) => setNumPages(n)}
            onLoadError={(err) => setLoadError(pdfUnavailableMessage(err.message))}
            loading={<div className="pdf-viewer-error">Loading PDF…</div>}
          >
            {viewerWidth !== null && (
              <div className="pdf-page-frame">
                <Page
                  pageNumber={currentPage}
                  width={viewerWidth}
                  renderTextLayer
                  renderAnnotationLayer={false}
                  customTextRenderer={renderPdfText}
                />
                {layout && highlightBlocks.map((block) => (
                  <div
                    key={block.bbox.join(",")}
                    className="pdf-byte-highlight"
                    style={{
                      left: `${(block.bbox[0] / layout.width) * 100}%`,
                      top: `${(block.bbox[1] / layout.height) * 100}%`,
                      width: `${((block.bbox[2] - block.bbox[0]) / layout.width) * 100}%`,
                      height: `${((block.bbox[3] - block.bbox[1]) / layout.height) * 100}%`,
                    }}
                  />
                ))}
              </div>
            )}
          </Document>
          {numPages && numPages > 1 && (
            <div className="pdf-viewer-nav">
              <Button minimal small icon="chevron-left" disabled={currentPage <= 1}
                onClick={() => setPage((p) => p - 1)} />
              <span style={{ fontFamily: "var(--text-mono)", fontSize: 9, color: "var(--text-dim)" }}>
                {currentPage} / {numPages}
              </span>
              <Button minimal small icon="chevron-right" disabled={currentPage >= numPages}
                onClick={() => setPage((p) => p + 1)} />
            </div>
          )}
        </>
      )}
    </div>
  );
}

function SkeletonCard() {
  return (
    <Card elevation={Elevation.ONE} style={{ padding: "10px 14px" }}>
      <div style={{ display: "flex", gap: 8, marginBottom: 8, alignItems: "center" }}>
        <div className={Classes.SKELETON} style={{ width: 90, height: 14, borderRadius: 2 }} />
        <div className={Classes.SKELETON} style={{ width: 220, height: 14, borderRadius: 2 }} />
        <div className={Classes.SKELETON} style={{ marginLeft: "auto", width: 36, height: 14, borderRadius: 2 }} />
      </div>
      <div style={{ display: "flex", gap: 6, marginBottom: 8 }}>
        <div className={Classes.SKELETON} style={{ width: 60, height: 12, borderRadius: 2 }} />
        <div className={Classes.SKELETON} style={{ width: 140, height: 12, borderRadius: 2 }} />
        <div className={Classes.SKELETON} style={{ width: 50, height: 12, borderRadius: 2 }} />
      </div>
      <div className={Classes.SKELETON} style={{ width: "100%", height: 12, marginBottom: 4, borderRadius: 2 }} />
      <div className={Classes.SKELETON} style={{ width: "80%", height: 12, borderRadius: 2 }} />
    </Card>
  );
}

function ProvenanceChunk({ prov }: { prov: ProvenanceSource }) {
  const [showPdf, setShowPdf] = useState(false);
  const metaFields: [string, string][] = [
    ["SOURCE", prov.source],
    [CHAR_OFFSET_LABEL, prov.charRange],
    ["PAGE", prov.page],
  ];
  if (prov.documentSha256) metaFields.push(["SHA-256", prov.documentSha256]);
  if (prov.extractor) metaFields.push(["EXTRACTOR", prov.extractor]);
  const pageNum = parseInt(prov.page) || 1;
  return (
    <div
      style={{
        padding: "10px 12px",
        background: "var(--surface-2)",
        border: "1px solid var(--border)",
        borderLeft: "2px solid var(--border)",
        borderRadius: 2,
      }}
    >
      <div style={{ display: "flex", gap: 14, marginBottom: 8, flexWrap: "wrap" }}>
        {metaFields.map(([label, val]) => (
          <div key={label}>
            <div className="section-label" style={{ marginBottom: 1 }}>{label}</div>
            <div className="data-value" style={{ fontSize: 11, wordBreak: "break-all" }}>{val}</div>
          </div>
        ))}
      </div>
      <Pre style={{ margin: 0, fontSize: 11, lineHeight: 1.75, whiteSpace: "pre-wrap" }}>
        {prov.preText}
        {prov.spans.map((s, i) => (
          <span key={i}>
            <span>{s.highlight.text}</span>
            {s.after}
          </span>
        ))}
      </Pre>
      <div style={{ display: "flex", gap: 6, marginTop: 8, alignItems: "center", flexWrap: "wrap" }}>
        <Tag minimal>{(prov.source.split(".").pop() ?? "file").toUpperCase()}</Tag>
        <Tag minimal>match {prov.conf.toFixed(2)}</Tag>
        <Button
          minimal small icon="document-open"
          text={showPdf ? "Close PDF" : "View in PDF"}
          onClick={() => setShowPdf((v) => !v)}
          style={{ marginLeft: "auto", fontFamily: "var(--text-mono)", fontSize: 10 }}
        />
      </div>
      {showPdf && (
        <PdfViewer
          source={prov.source}
          page={pageNum}
          highlightText={prov.spans.map((span) => span.highlight.text).join("\n")}
        />
      )}
    </div>
  );
}

function ResultCard({
  result,
  expanded,
  highlighted,
  clinicianMode,
  onToggle,
}: {
  result: TrialResult;
  expanded: boolean;
  highlighted: boolean;
  clinicianMode: boolean;
  onToggle: () => void;
}) {
  return (
    <Card
      elevation={expanded ? Elevation.TWO : Elevation.ONE}
      style={{
        padding: "10px 14px",
        outline: highlighted ? "2px solid var(--focus-ring)" : "none",
        transition: "outline 0.15s",
      }}
    >
      {/* Header — clickable to expand */}
      <div
        style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8, marginBottom: 6, cursor: "pointer" }}
        onClick={onToggle}
      >
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 4, flexWrap: "wrap" }}>
            <Tag minimal intent={Intent.PRIMARY} style={{ fontFamily: "var(--text-mono)", fontSize: 10 }}>
              {result.nct}
            </Tag>
            <span style={{ fontSize: 12, fontWeight: 500, color: "var(--text-primary)" }}>{result.title}</span>
          </div>
          <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
            <Tag minimal>{result.phase}</Tag>
            <Tag minimal intent={enrollmentIntent(result.enrollmentStatus)}>{result.enrollmentStatus}</Tag>
            <span style={{ fontFamily: "var(--text-mono)", fontSize: 10, color: "var(--text-dim)" }}>{result.sponsor}</span>
          </div>
        </div>
        <div style={{ display: "flex", gap: 5, alignItems: "center", flexShrink: 0 }}>
          {!clinicianMode && <Tag minimal>{result.strategy}</Tag>}
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 2 }}>
            <Tag minimal>match {result.matchScore.toFixed(2)}</Tag>
            <div style={{ width: 36, height: 2, borderRadius: 1, background: "var(--border)", overflow: "hidden" }}>
              <div style={{
                height: "100%",
                width: `${Math.max(0, Math.min(result.matchScore, 1)) * 100}%`,
                background: "var(--text-dim)",
                borderRadius: 1,
                transition: "width 0.3s var(--ease-out)",
              }} />
            </div>
          </div>
          <Icon icon={expanded ? "chevron-up" : "chevron-down"} size={12} color="var(--text-dim)" />
        </div>
      </div>

      {/* Snippet */}
      <p style={{ margin: 0, fontSize: 12, color: "var(--text-secondary)", lineHeight: 1.6 }}>{result.snippet}</p>
      <div style={{ marginTop: 5, fontFamily: "var(--text-mono)", fontSize: 10, color: "var(--text-dim)" }}>
        {result.source}
        {!clinicianMode && ` · ${result.location}`}
      </div>

      {/* Inline provenance */}
      {expanded && (
        <div style={{ marginTop: 12 }}>
          <Divider style={{ margin: "0 0 10px" }} />
          {/* Matched criteria — shown only on expand */}
          <div style={{ display: "flex", gap: 5, marginBottom: 10, flexWrap: "wrap", alignItems: "center" }}>
            <span style={{ fontFamily: "var(--text-mono)", fontSize: 9, color: "var(--text-dim)" }}>MATCHED:</span>
            {result.matchedCriteria.map((c) => (
              <Tag key={c} minimal intent={Intent.PRIMARY} style={{ fontSize: 10 }}>{c}</Tag>
            ))}
          </div>
          <div className="section-label" style={{ marginBottom: 8 }}>
            BYTE-LEVEL PROVENANCE — {result.provenances.length} source{result.provenances.length > 1 ? "s" : ""}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {result.provenances.map((prov, i) => (
              <ProvenanceChunk key={i} prov={prov} />
            ))}
          </div>
        </div>
      )}
    </Card>
  );
}

// ─── Main component ───────────────────────────────────────────

export default function QueryPane({
  clinicianMode,
  externalFill,
  activeDocument,
  onQueryComplete,
}: {
  clinicianMode: boolean;
  externalFill?: string;
  activeDocument: ActiveDocumentContext | null;
  onQueryComplete?: (query: string, hitCount: number) => void;
}) {
  const [query, setQuery] = useState("");
  const [expandedResult, setExpanded] = useState<string | number | null>(null);
  const [displayCount, setDisplayCount] = useState(3);
  const [showFilters, setShowFilters] = useState(false);
  const [activeFilters, setActiveFilters] = useState<{ phase: string[]; status: string[]; strategy: string[] }>({
    phase: [], status: [], strategy: [],
  });
  const [highlightedNct, setHighlighted] = useState<string | null>(null);
  const [synthesisExpanded, setSynthesisExpanded] = useState(false);
  const [maximizedPane, setMaximizedPane] = useState<DetailPane | null>(null);
  const [collapsedPanes, setCollapsedPanes] = useState<Record<DetailPane, boolean>>({
    provenance: false,
    graph: false,
  });

  // Search input ref for keyboard shortcut
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Vertical split: top (results) / bottom (provenance + graph)
  const [splitPct, setSplitPct] = useState(60);
  const [vDragging, setVDragging] = useState(false);
  const vDragStartY = useRef(0);
  const vDragStartPct = useRef(60);
  const contentRef = useRef<HTMLDivElement>(null);
  // Track executed query for onQueryComplete notification
  const lastRanQuery = useRef<string>("");
  const lastNotifiedQ = useRef<string>("");
  // Track last external fill to avoid re-firing on same value
  const lastExternalFill = useRef<string | undefined>(undefined);

  // Live API state via polling hook
  const {
    queryState,
    results: liveResults,
    graph: liveGraph,
    meta: liveMeta,
    errorMsg: liveErrorMsg,
    emptyOutcome,
    synthesis,
    synthesisLoading,
    synthesisError,
    synthesisModel,
    synthesisFallbackUsed,
    runQuery: apiRunQuery,
    retrySynthesis,
    resetQuery,
  } = useQueryPoll();

  function fillDemoQuery(text: string) {
    setQuery(text);
    window.requestAnimationFrame(() => searchInputRef.current?.focus());
  }

  function runQuery() {
    const q = query.trim();
    if (q.length < 3) return;
    lastRanQuery.current = q;
    setExpanded(null);
    setDisplayCount(3);
    setHighlighted(null);
    apiRunQuery(q, { topK: 10, activeDocument });
  }

  function toggleFilter(category: keyof typeof activeFilters, value: string) {
    setActiveFilters((prev) => {
      const cur = prev[category];
      return { ...prev, [category]: cur.includes(value) ? cur.filter((v) => v !== value) : [...cur, value] };
    });
  }

  function filteredResults(): TrialResult[] {
    const source = liveResults;
    return source.filter((r) => {
      if (activeFilters.phase.length > 0 && !activeFilters.phase.includes(r.phase)) return false;
      if (activeFilters.status.length > 0 && !activeFilters.status.includes(r.enrollmentStatus)) return false;
      if (activeFilters.strategy.length > 0 && !activeFilters.strategy.includes(r.strategy)) return false;
      return true;
    });
  }

  function handleGraphTrialClick(nctId: string) {
    setHighlighted(nctId);
  }

  // ── Effects ──────────────────────────────────────────────────

  // Vertical split drag
  useEffect(() => {
    if (!vDragging) return;
    function onMove(e: MouseEvent) {
      const h = contentRef.current?.offsetHeight ?? 600;
      const delta = e.clientY - vDragStartY.current;
      const next = Math.min(80, Math.max(20, vDragStartPct.current + (delta / h) * 100));
      setSplitPct(next);
    }
    function onUp() { setVDragging(false); }
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
    return () => {
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
    };
  }, [vDragging]);

  // Prefill search input when a history item is selected
  useEffect(() => {
    if (externalFill !== undefined && externalFill !== lastExternalFill.current) {
      lastExternalFill.current = externalFill;
      if (externalFill) setQuery(externalFill);
    }
  }, [externalFill]);

  // Notify parent once per query when results arrive
  useEffect(() => {
    if (
      queryState === "results" &&
      lastRanQuery.current &&
      lastRanQuery.current !== lastNotifiedQ.current
    ) {
      lastNotifiedQ.current = lastRanQuery.current;
      onQueryComplete?.(lastRanQuery.current, liveResults.length);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryState, liveResults.length]);

  // Collapse synthesis when a new query starts
  useEffect(() => {
    if (synthesisLoading) setSynthesisExpanded(false);
  }, [synthesisLoading]);

  // Keyboard shortcut: "/" focuses search, Escape restores the workspace or blurs.
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const tag = (document.activeElement as HTMLElement)?.tagName;
      if (e.key === "/" && tag !== "INPUT" && tag !== "TEXTAREA") {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
      if (e.key === "Escape") {
        if (maximizedPane) {
          e.preventDefault();
          const paneToRestore = maximizedPane;
          setMaximizedPane(null);
          window.requestAnimationFrame(() => {
            document.getElementById(`${paneToRestore}-pane-toggle`)?.focus();
          });
        } else {
          searchInputRef.current?.blur();
        }
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [maximizedPane]);

  function onVDragStart(e: React.MouseEvent) {
    e.preventDefault();
    vDragStartY.current = e.clientY;
    vDragStartPct.current = splitPct;
    setVDragging(true);
  }

  function toggleCollapsedPane(pane: DetailPane) {
    setCollapsedPanes((current) => ({ ...current, [pane]: !current[pane] }));
    setMaximizedPane((current) => (current === pane ? null : current));
  }

  function toggleMaximizedPane(pane: DetailPane) {
    setCollapsedPanes((current) => ({ ...current, [pane]: false }));
    setMaximizedPane((current) => (current === pane ? null : pane));
  }

  const results = filteredResults();
  const visibleResults = results.slice(0, displayCount);
  const hasMore = displayCount < results.length;
  const anyFilterActive = Object.values(activeFilters).some((a) => a.length > 0);
  const selectedForProvenance = results.find((r) => r.id === expandedResult) ?? results[0];
  const canRunQuery = query.trim().length >= 3;
  const hasExecutedQuery = queryState !== "idle";
  const provenanceCollapsed = collapsedPanes.provenance && maximizedPane !== "provenance";
  const graphCollapsed = collapsedPanes.graph && maximizedPane !== "graph";
  const bothDetailPanesCollapsed = provenanceCollapsed && graphCollapsed;
  const oneDetailPaneCollapsed = provenanceCollapsed !== graphCollapsed;
  const detailRowClass = [
    "query-detail-row",
    maximizedPane ? "query-detail-row--maximized" : "",
    bothDetailPanesCollapsed ? "query-detail-row--headers-only" : "",
    !maximizedPane && oneDetailPaneCollapsed ? "query-detail-row--single" : "",
  ].filter(Boolean).join(" ");

  // ── Panels ────────────────────────────────────────────────

  function renderResultsPanel() {
    if (queryState === "idle") {
      return (
        <NonIdealState
          className="query-empty-state"
          icon="search"
          title="Enter a query"
          description="Click a question to put it in the box, then press Run."
          action={
            <div className="demo-query-list">
              {DEMO_QUERIES.map((text) => (
                <Button
                  key={text}
                  className="demo-query-button"
                  fill
                  minimal
                  icon="citation"
                  text={text}
                  onClick={() => fillDemoQuery(text)}
                />
              ))}
              {!clinicianMode && (
                <div className="demo-query-hint">Type “error” or “empty” to preview those states.</div>
              )}
            </div>
          }
        />
      );
    }
    if (queryState === "loading") {
      return (
        <div style={{ display: "flex", flexDirection: "column", gap: 8, paddingTop: 8 }}>
          {[1, 2, 3].map((i) => <SkeletonCard key={i} />)}
        </div>
      );
    }
    if (queryState === "error") {
      return (
        <div style={{ paddingTop: 8 }}>
          <Callout intent={Intent.DANGER} icon="error" title={clinicianMode ? "Search unavailable" : "Retrieval failed"}>
            <p style={{ margin: "6px 0 10px", fontSize: 12 }}>
              {clinicianMode
                ? "The search service is temporarily unavailable. Please try again in a moment."
                : (liveErrorMsg ?? "The retrieval pipeline returned an error.")}
            </p>
            <Button small intent={Intent.DANGER} text="Retry" onClick={runQuery} />
          </Callout>
        </div>
      );
    }
    if (queryState === "empty") {
      return (
        <NonIdealState
          icon="search-template"
          title="No results"
          description={(
            <div>
              <div>{emptyOutcome?.message ?? "No relevant evidence was found."}</div>
              <div style={{ marginTop: 4 }}>{emptyOutcome?.action ?? "Refine the query and try again."}</div>
            </div>
          )}
        />
      );
    }
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>

        {/* ── Meta row ─────────────────────────────────────────── */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingTop: 2 }}>
          <span style={{ fontFamily: "var(--text-mono)", fontSize: 10, color: "var(--text-dim)" }}>
            {results.length} source{results.length !== 1 ? "s" : ""} · showing {Math.min(displayCount, results.length)}
          </span>
          {anyFilterActive && (
            <Tag
              minimal
              intent={Intent.WARNING}
              onRemove={() => setActiveFilters({ phase: [], status: [], strategy: [] })}
            >
              filters active
            </Tag>
          )}
        </div>
        {results.length === 0 && (
          <Callout intent={Intent.PRIMARY} icon="diagram-tree">
            Structured graph evidence was found. The clinical summary is grounded in those facts.
          </Callout>
        )}
        {visibleResults.map((result, index) => (
          <div
            key={result.id}
            className="result-card-enter"
            style={{ animationDelay: `${index * 55}ms` }}
          >
            <ResultCard
              result={result}
              expanded={expandedResult === result.id}
              highlighted={highlightedNct === result.nct}
              clinicianMode={clinicianMode}
              onToggle={() => {
                const next = expandedResult === result.id ? null : result.id;
                setExpanded(next);
                if (next) setHighlighted(null);
              }}
            />
            <Tag
              minimal
              intent={activeDocument ? Intent.PRIMARY : Intent.NONE}
              icon={activeDocument ? "document" : "book"}
              title={activeDocument
                ? `Queries are limited to ${activeDocument.filename}`
                : "No active upload; queries use the literature index"}
              style={{
                flexShrink: 0,
                maxWidth: 220,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {activeDocument ? `Searching: ${activeDocument.filename}` : "Searching: literature"}
            </Tag>
          </div>
        ))}
        {hasMore && (
          <Button
            minimal fill
            icon="plus"
            text={`Load more · ${results.length - displayCount} remaining`}
            onClick={() => setDisplayCount((c) => c + 5)}
            style={{ fontFamily: "var(--text-mono)", fontSize: 11 }}
          />
        )}
      </div>
    );
  }

  function renderProvenancePanel() {
    if (!selectedForProvenance) {
      return (
        <NonIdealState
          icon="search-template"
          title="No results yet"
          description="Run a query to load provenance data."
        />
      );
    }
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {expandedResult === null && (
          <Callout intent={Intent.NONE} icon="info-sign">
            <span style={{ fontSize: 12 }}>Expand a result card to load its full provenance here.</span>
          </Callout>
        )}
        <div>
          <div className="section-label" style={{ marginBottom: 4 }}>
            {selectedForProvenance.nct} — {selectedForProvenance.title}
          </div>
          <div style={{ display: "flex", gap: 5, marginBottom: 10, flexWrap: "wrap" }}>
            {selectedForProvenance.matchedCriteria.map((c) => (
              <Tag key={c} minimal intent={Intent.PRIMARY} style={{ fontSize: 10 }}>{c}</Tag>
            ))}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {selectedForProvenance.provenances.map((p, i) => (
              <ProvenanceChunk key={i} prov={p} />
            ))}
          </div>
        </div>
      </div>
    );
  }

  function renderGraphPanel() {
    return (
      <KnowledgeGraph
        onTrialClick={handleGraphTrialClick}
        highlightedNct={highlightedNct}
        nodes={liveGraph?.nodes}
        edges={liveGraph?.edges}
      />
    );
  }

  return (
    <div className="query-pane" style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden", minWidth: 0 }}>

      {/* Search bar */}
      <div
        className={maximizedPane ? "query-pane-hidden" : undefined}
        style={{
          padding: "10px 14px",
          borderBottom: "1px solid var(--border-strong)",
          display: "flex",
          alignItems: "center",
          gap: 8,
        }}
      >
        <InputGroup
          className="query-input"
          aria-label="Search the clinical knowledge base. Press slash to focus."
          placeholder="Search the clinical knowledge base"
          leftIcon="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && canRunQuery && runQuery()}
          fill
          inputRef={searchInputRef}
          style={{ fontFamily: "var(--text-mono)" }}
          rightElement={
            query ? (
              <Button minimal icon="cross" onClick={() => { setQuery(""); resetQuery(); }} />
            ) : (
              <kbd className="search-shortcut" aria-hidden="true">/</kbd>
            )
          }
        />
        {/* Filter — floats as Popover, no layout shift */}
        <Popover
          isOpen={showFilters}
          onClose={() => setShowFilters(false)}
          placement="bottom-end"
          content={
            <div style={{ padding: "12px 14px", minWidth: 240, display: "flex", flexDirection: "column", gap: 10 }}>
              {(Object.entries(FILTER_OPTIONS) as [keyof typeof FILTER_OPTIONS, string[]][]).map(([cat, options]) => (
                <div key={cat}>
                  <div className="section-label" style={{ marginBottom: 6 }}>{cat.toUpperCase()}</div>
                  <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
                    {options.map((opt) => {
                      const active = activeFilters[cat].includes(opt);
                      return (
                        <Tag
                          key={opt}
                          minimal={!active}
                          intent={active ? Intent.PRIMARY : Intent.NONE}
                          interactive
                          onClick={() => toggleFilter(cat, opt)}
                          style={{ fontSize: 10, cursor: "pointer" }}
                        >
                          {opt}
                        </Tag>
                      );
                    })}
                  </div>
                </div>
              ))}
              {anyFilterActive && (
                <Button
                  minimal small fill
                  intent={Intent.WARNING}
                  text="Clear all filters"
                  onClick={() => { setActiveFilters({ phase: [], status: [], strategy: [] }); setShowFilters(false); }}
                  style={{ fontFamily: "var(--text-mono)", fontSize: 10, marginTop: 2 }}
                />
              )}
            </div>
          }
        >
          <Button
            minimal
            icon="filter"
            active={showFilters || anyFilterActive}
            onClick={() => setShowFilters((v) => !v)}
            title="Advanced filters"
            style={{ flexShrink: 0 }}
          />
        </Popover>
        <Button
          className="primary-action"
          intent={Intent.PRIMARY}
          text="RUN"
          loading={queryState === "loading"}
          disabled={!canRunQuery || queryState === "loading"}
          onClick={runQuery}
          style={{ flexShrink: 0, fontFamily: "var(--text-mono)", letterSpacing: "0.08em" }}
        />
      </div>

      {/* Synthesis banner — sticky, above the scroll area */}
      {queryState === "results" && (
        <div className={`synthesis-banner${maximizedPane ? " query-pane-hidden" : ""}`}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: synthesisLoading || synthesis || synthesisError ? 6 : 0 }}>
            <span className="section-label" style={{ margin: 0 }}>
              {clinicianMode ? "CLINICAL SUMMARY" : "AI SYNTHESIS"}
            </span>
            {synthesisLoading && <Tag minimal intent={Intent.PRIMARY} style={{ fontSize: 9 }}>generating…</Tag>}
            {!synthesisLoading && synthesis && !synthesisError && (
              <Tag minimal intent={Intent.SUCCESS} style={{ fontSize: 9 }}>done</Tag>
            )}
            {!synthesisLoading && synthesisError && (
              <Tag minimal intent={Intent.WARNING} style={{ fontSize: 9 }}>interrupted</Tag>
            )}
            {synthesis && synthesisFallbackUsed && (
              <Tag minimal intent={Intent.WARNING} style={{ fontSize: 9 }}>
                Fallback · {synthesisModel ?? "unidentified model"}
              </Tag>
            )}
            {synthesis && (
              <Button
                minimal small
                icon={synthesisExpanded ? "chevron-up" : "chevron-down"}
                onClick={() => setSynthesisExpanded((v) => !v)}
                title={synthesisExpanded ? "Collapse summary" : "Expand summary"}
                style={{ marginLeft: "auto", height: 18, minHeight: 18, minWidth: 18, padding: 0 }}
              />
            )}
          </div>
          {synthesis ? (
            <div
              style={{
                overflow: "hidden",
                maxHeight: synthesisExpanded ? "none" : "4.5em",
                transition: "max-height 0.2s ease",
                position: "relative",
              }}
            >
              <SynthesisDocument source={synthesis} streaming={synthesisLoading} />
              {!synthesisExpanded && (
                <div
                  style={{
                    position: "absolute", bottom: 0, left: 0, right: 0, height: "1.5em",
                    background: "linear-gradient(transparent, var(--surface-1))",
                    pointerEvents: "none",
                  }}
                />
              )}
            </div>
          ) : synthesisLoading ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
              <div className={Classes.SKELETON} style={{ height: 11, width: "100%", borderRadius: 2 }} />
              <div className={Classes.SKELETON} style={{ height: 11, width: "85%", borderRadius: 2 }} />
            </div>
          ) : synthesisError ? (
            <Callout intent={Intent.WARNING} icon="warning-sign" title="Synthesis unavailable">
              <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}>
                <span>{synthesisError.message}</span>
                <Button
                  small
                  minimal
                  intent={Intent.WARNING}
                  text="Retry"
                  onClick={retrySynthesis}
                  style={{ marginLeft: "auto", flexShrink: 0 }}
                />
              </div>
            </Callout>
          ) : null}
          {synthesis && synthesisError && (
            <Callout intent={Intent.WARNING} icon="warning-sign" style={{ marginTop: 8 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}>
                <span>{synthesisError.message}</span>
                <Button small minimal intent={Intent.WARNING} text="Retry" onClick={retrySynthesis} />
              </div>
            </Callout>
          )}
        </div>
      )}

      {/* Resizable split: results (top) | provenance + graph (bottom) */}
      <div
        ref={contentRef}
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          minHeight: 0,
          cursor: vDragging ? "row-resize" : undefined,
          userSelect: vDragging ? "none" : undefined,
        }}
      >

        {/* Top: Results */}
        <div
          className={maximizedPane ? "query-pane-hidden" : undefined}
          style={{ flex: hasExecutedQuery && !bothDetailPanesCollapsed ? splitPct : 1, overflow: "auto", padding: "10px 14px 14px", minHeight: 0 }}
        >
          {renderResultsPanel()}
        </div>

        {hasExecutedQuery && (
          <>
            {!bothDetailPanesCollapsed && (
              <div className={`v-split-handle${maximizedPane ? " query-pane-hidden" : ""}`} onMouseDown={onVDragStart}>
                <div className="v-split-line" />
                <div className="v-split-grip">···</div>
              </div>
            )}

            {/* Bottom: Provenance | Entity Graph */}
            <div
              className={detailRowClass}
              style={{
                flex: maximizedPane ? 1 : bothDetailPanesCollapsed ? "0 0 auto" : 100 - splitPct,
                display: "flex",
                overflow: "hidden",
                minHeight: 0,
                pointerEvents: vDragging ? "none" : undefined,
              }}
            >

              {/* Provenance half */}
              <section
                id="provenance-detail-pane"
                className={`query-detail-pane query-detail-pane--provenance${maximizedPane === "graph" ? " query-pane-hidden" : ""}${provenanceCollapsed ? " query-detail-pane--collapsed" : ""}`}
                aria-labelledby="provenance-detail-heading"
              >
                <DetailPaneHeader
                  pane="provenance"
                  label="PROVENANCE"
                  maximized={maximizedPane === "provenance"}
                  collapsed={provenanceCollapsed}
                  onToggleMaximize={() => toggleMaximizedPane("provenance")}
                  onToggleCollapse={() => toggleCollapsedPane("provenance")}
                />
                <div className="query-detail-body query-detail-body--provenance">
                  {renderProvenancePanel()}
                </div>
              </section>

              {/* Knowledge Graph half */}
              <section
                id="graph-detail-pane"
                className={`query-detail-pane query-detail-pane--graph${maximizedPane === "provenance" ? " query-pane-hidden" : ""}${graphCollapsed ? " query-detail-pane--collapsed" : ""}`}
                aria-labelledby="graph-detail-heading"
              >
                <DetailPaneHeader
                  pane="graph"
                  label="KNOWLEDGE GRAPH"
                  maximized={maximizedPane === "graph"}
                  collapsed={graphCollapsed}
                  onToggleMaximize={() => toggleMaximizedPane("graph")}
                  onToggleCollapse={() => toggleCollapsedPane("graph")}
                />
                <div className="query-detail-body query-detail-body--graph">
                  {renderGraphPanel()}
                </div>
              </section>

            </div>
          </>
        )}
      </div>

      {!clinicianMode && (
        <div
          className={maximizedPane ? "query-pane-hidden" : undefined}
          style={{
            borderTop: "1px solid var(--border)",
            padding: "4px 14px",
            display: "flex",
            alignItems: "center",
            gap: 6,
            flexWrap: "wrap",
          }}
        >
            {([
              ["HITS", queryState === "results" ? String(liveMeta?.totalHits ?? results.length) : "—"],
              ["LATENCY", queryState === "results" && liveMeta ? `${liveMeta.latencyMs}ms` : "—"],
              ["INDEX", liveMeta?.indexVersion ?? "—"],
              ["STRATEGY", liveMeta?.strategy ?? "—"],
            ] as [string, string][]).map(([label, val]) => (
              <span key={label} className="status-chip">
                <span style={{ opacity: 0.55 }}>{label}</span>
                <strong style={{ fontWeight: 500, color: "var(--text-primary)" }}>{val}</strong>
              </span>
            ))}
        </div>
      )}
    </div>
  );
}
