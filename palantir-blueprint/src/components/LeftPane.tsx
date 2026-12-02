import { Button, Divider, Tag } from "@blueprintjs/core";
import type { TrialResult } from "../lib/adapters";
import { bookletPage } from "../lib/provenance";

// ─── Types ────────────────────────────────────────────────────

export interface QueryHistoryItem {
  id: string;
  query: string;
  ts: number;
  hitCount: number;
}

interface LeftPaneProps {
  history: QueryHistoryItem[];
  onSelect: (query: string) => void;
  onClearHistory: () => void;
  chunks: TrialResult[];
  selectedChunkId: string | number | null;
  onSelectChunk: (id: string | number) => void;
}

// ─── Helpers ──────────────────────────────────────────────────

function formatTs(ts: number): string {
  const diff = Date.now() - ts;
  if (diff < 60_000)       return "just now";
  if (diff < 3_600_000)    return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000)   return `${Math.floor(diff / 3_600_000)}h ago`;
  return new Date(ts).toLocaleDateString();
}

// ─── Component ────────────────────────────────────────────────

export default function LeftPane({
  history,
  onSelect,
  onClearHistory,
  chunks,
  selectedChunkId,
  onSelectChunk,
}: LeftPaneProps) {
  return (
    <div className="left-pane">

      {/* ── Previous Queries ─────────────────────────────── */}
      <div className="left-pane-section-header">
        <span className="section-label" style={{ margin: 0 }}>PREVIOUS QUERIES</span>
        <div style={{ display: "flex", alignItems: "center", gap: 2 }}>
          {history.length > 0 && (
            <Tag minimal style={{ fontSize: 9, padding: "1px 5px" }}>{history.length}</Tag>
          )}
          {history.length > 0 && (
            <Button
              minimal small icon="small-cross"
              onClick={onClearHistory}
              style={{ height: 20, minHeight: 20, minWidth: 20, padding: "0 4px" }}
              title="Clear history"
            />
          )}
        </div>
      </div>

      <div className="left-pane-history">
        {history.length === 0 ? (
          <div className="left-pane-empty">
            <span style={{ fontSize: 18, opacity: 0.35 }}>⌕</span>
            <span>No queries yet</span>
          </div>
        ) : (
          [...history].reverse().map((item) => (
            <button
              key={item.id}
              className="history-item"
              onClick={() => onSelect(item.query)}
              title={`Re-run: ${item.query}`}
            >
              <div className="history-item-query">{item.query}</div>
              <div className="history-item-meta">
                <span>{formatTs(item.ts)}</span>
                <Tag minimal style={{ fontSize: 9, padding: "1px 5px" }}>
                  {item.hitCount} hit{item.hitCount !== 1 ? "s" : ""}
                </Tag>
              </div>
            </button>
          ))
        )}
      </div>

      <Divider style={{ margin: 0 }} />

      <div className="left-pane-section-header">
        <span className="section-label" style={{ margin: 0 }}>RETRIEVED CHUNKS</span>
        {chunks.length > 0 && (
          <Tag minimal style={{ fontSize: 9, padding: "1px 5px" }}>{chunks.length}</Tag>
        )}
      </div>

      <div className="left-pane-chunks">
        {chunks.length === 0 ? (
          <div className="left-pane-empty">
            <span>Run a query to list retrieved passages.</span>
          </div>
        ) : (
          chunks.map((chunk) => {
            const provenance = chunk.provenances[0];
            const pdfPage = provenance ? parseInt(provenance.page, 10) : NaN;
            const page = bookletPage(provenance?.source ?? "", pdfPage) ?? (Number.isFinite(pdfPage) ? pdfPage : null);
            return (
              <button
                key={chunk.id}
                type="button"
                className={`chunk-item${chunk.id === selectedChunkId ? " chunk-item--active" : ""}`}
                onClick={() => onSelectChunk(chunk.id)}
                title={chunk.title}
              >
                <div className="chunk-item-title">{chunk.title}</div>
                <div className="chunk-item-meta">
                  <span>{chunk.nct}</span>
                  {page && <span>p.{page}</span>}
                  <span>{chunk.matchScore.toFixed(2)}</span>
                </div>
              </button>
            );
          })
        )}
      </div>

    </div>
  );
}
