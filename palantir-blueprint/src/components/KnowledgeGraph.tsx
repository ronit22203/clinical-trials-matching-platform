import { useRef, useState } from "react";
import { Tag, Intent } from "@blueprintjs/core";

type NodeType = "patient" | "condition" | "medication" | "lab" | "trial" | "relation";

function tally(count: number, singular: string): string {
  return `${count} ${singular}${count === 1 ? "" : "s"}`;
}

interface GraphNode {
  id: string;
  label: string;
  sublabel?: string;
  type: NodeType;
  x: number;
  y: number;
  nctId?: string;
}

interface GraphEdge {
  from: string;
  to: string;
  label: string;
}

const NODE_COLORS: Record<NodeType, { fill: string; stroke: string; text: string }> = {
  patient:    { fill: "var(--graph-patient-fill)", stroke: "var(--graph-patient-stroke)", text: "var(--graph-patient-text)" },
  condition:  { fill: "var(--graph-condition-fill)", stroke: "var(--graph-condition-stroke)", text: "var(--graph-condition-text)" },
  medication: { fill: "var(--graph-medication-fill)", stroke: "var(--graph-medication-stroke)", text: "var(--graph-medication-text)" },
  lab:        { fill: "var(--graph-lab-fill)", stroke: "var(--graph-lab-stroke)", text: "var(--graph-lab-text)" },
  trial:      { fill: "var(--graph-trial-fill)", stroke: "var(--graph-trial-stroke)", text: "var(--graph-trial-text)" },
  relation:   { fill: "var(--graph-relation-fill)", stroke: "var(--graph-relation-stroke)", text: "var(--graph-relation-text)" },
};

function labelLines(label: string): string[] {
  if (label.length <= 18) return [label];
  const breakAt = label.lastIndexOf(" ", 18);
  const cut = breakAt > 6 ? breakAt : 18;
  const second = label.slice(cut).trim();
  return [
    label.slice(0, cut),
    second.length > 18 ? `${second.slice(0, 17)}…` : second,
  ];
}

function GraphNodeLabel({
  node,
  active,
  color,
}: {
  node: { x: number; y: number; label: string };
  active: boolean;
  color: string;
}) {
  const dx = node.x - 230;
  const dy = node.y - 200;
  const dist = Math.hypot(dx, dy);
  const lines = labelLines(node.label);
  let x = node.x;
  let y = node.y - 18;
  let anchor: "start" | "middle" | "end" = "middle";
  if (dist >= 24) {
    const ux = dx / dist;
    const uy = dy / dist;
    x = node.x + ux * 14;
    y = node.y + uy * 16;
    anchor = ux > 0.4 ? "start" : ux < -0.4 ? "end" : "middle";
    if (uy < -0.35) y -= (lines.length - 1) * 11;
  }
  return (
    <text
      x={x}
      y={y}
      textAnchor={anchor}
      fontSize={9}
      fill={active ? color : "var(--text-primary)"}
      fontFamily="monospace"
      style={{ pointerEvents: "none" }}
    >
      {lines.map((line, index) => (
        <tspan key={index} x={x} dy={index === 0 ? 0 : 11}>{line}</tspan>
      ))}
    </text>
  );
}

interface KnowledgeGraphProps {
  onTrialClick?: (nctId: string) => void;
  highlightedNct?: string | null;
  // When provided, live data from the query response replaces the static demo graph.
  nodes?: GraphNode[];
  edges?: GraphEdge[];
}

export default function KnowledgeGraph({ onTrialClick, highlightedNct, nodes: propNodes, edges: propEdges }: KnowledgeGraphProps) {
  const liveNodes = propNodes ?? [];
  const liveEdges = propEdges ?? [];

  const svgRef = useRef<SVGSVGElement>(null);
  const [positions, setPositions] = useState<Record<string, { x: number; y: number }>>(
    () => Object.fromEntries(liveNodes.map((n) => [n.id, { x: n.x, y: n.y }]))
  );
  const [selectedNode, setSelectedNode] = useState<string | null>(null);
  const [hoveredNode, setHoveredNode] = useState<string | null>(null);
  const [hoveredEdge, setHoveredEdge] = useState<number | null>(null);

  // Re-seed positions only when the live node identity set changes (new query result).
  const prevNodeIdsRef = useRef<string>("");
  const nodeIdKey = liveNodes.map((n) => n.id).join(",");
  if (nodeIdKey !== prevNodeIdsRef.current) {
    prevNodeIdsRef.current = nodeIdKey;
    // Merge: preserve existing drag positions, seed new nodes at their suggested coords.
    setPositions((prev) => {
      const next: Record<string, { x: number; y: number }> = {};
      liveNodes.forEach((n) => {
        next[n.id] = prev[n.id] ?? { x: n.x, y: n.y };
      });
      return next;
    });
    setSelectedNode(null);
  }
  const dragRef = useRef<{
    id: string;
    nodeStartX: number;
    nodeStartY: number;
    svgStartX: number;
    svgStartY: number;
    moved: boolean;
  } | null>(null);

  function toSVGCoords(e: React.MouseEvent): { x: number; y: number } {
    if (!svgRef.current) return { x: 0, y: 0 };
    const pt = svgRef.current.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const ctm = svgRef.current.getScreenCTM();
    if (!ctm) return { x: 0, y: 0 };
    const r = pt.matrixTransform(ctm.inverse());
    return { x: r.x, y: r.y };
  }

  function getConnected(id: string): Set<string> {
    const s = new Set<string>();
    liveEdges.forEach((e) => {
      if (e.from === id) s.add(e.to);
      if (e.to === id) s.add(e.from);
    });
    return s;
  }

  function isDimmed(nodeId: string): boolean {
    if (!selectedNode) return false;
    return nodeId !== selectedNode && !getConnected(selectedNode).has(nodeId);
  }

  function isEdgeDimmed(edge: GraphEdge): boolean {
    if (!selectedNode) return false;
    return edge.from !== selectedNode && edge.to !== selectedNode;
  }

  function pointFor(id: string): { x: number; y: number } | null {
    const dragged = positions[id];
    if (dragged) return dragged;
    const node = liveNodes.find((n) => n.id === id);
    return node ? { x: node.x, y: node.y } : null;
  }

  function handleNodeMouseDown(e: React.MouseEvent, nodeId: string) {
    e.stopPropagation();
    const origin = pointFor(nodeId);
    if (!origin) return;
    const svg = toSVGCoords(e);
    dragRef.current = {
      id: nodeId,
      nodeStartX: origin.x,
      nodeStartY: origin.y,
      svgStartX: svg.x,
      svgStartY: svg.y,
      moved: false,
    };
  }

  function handleSVGMouseMove(e: React.MouseEvent) {
    if (!dragRef.current) return;
    const svg = toSVGCoords(e);
    const dx = svg.x - dragRef.current.svgStartX;
    const dy = svg.y - dragRef.current.svgStartY;
    if (Math.abs(dx) + Math.abs(dy) > 3) dragRef.current.moved = true;
    setPositions((prev) => ({
      ...prev,
      [dragRef.current!.id]: {
        x: dragRef.current!.nodeStartX + dx,
        y: dragRef.current!.nodeStartY + dy,
      },
    }));
  }

  function handleSVGMouseUp() {
    dragRef.current = null;
  }

  function handleNodeClick(e: React.MouseEvent, node: GraphNode) {
    e.stopPropagation();
    if (dragRef.current?.moved) return;
    const next = selectedNode === node.id ? null : node.id;
    setSelectedNode(next);
    if (next && node.nctId) onTrialClick?.(node.nctId);
  }

  const renderedNodes = liveNodes.map((n) => ({ ...n, ...positions[n.id] }));
  const selectedNodeData = selectedNode ? liveNodes.find((n) => n.id === selectedNode) : null;
  const connected = selectedNode ? getConnected(selectedNode) : new Set<string>();

  if (liveNodes.length === 0) {
    return (
      <div className="knowledge-graph">
        <div className="knowledge-graph-toolbar">
          <span className="section-label">{tally(0, "node")} · {tally(0, "edge")}</span>
        </div>
        <div className="knowledge-graph-empty">
          <span style={{ fontFamily: "var(--text-mono)", fontSize: 11, color: "var(--text-dim)" }}>
            No knowledge graph facts matched this query
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="knowledge-graph">
      <div className="knowledge-graph-toolbar">
        <span className="section-label">
          {tally(renderedNodes.length, "node")} · {tally(liveEdges.length, "edge")}
        </span>
        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
          {selectedNode && (
            <Tag minimal intent={Intent.PRIMARY} onRemove={() => setSelectedNode(null)}>
              {selectedNodeData?.label}
            </Tag>
          )}
          <span style={{ fontFamily: "var(--text-mono)", fontSize: 9, color: "var(--text-dim)" }}>
            drag · click to select
          </span>
        </div>
      </div>

      <div className="knowledge-graph-canvas">
        <svg
          ref={svgRef}
          className="knowledge-graph-svg"
          viewBox="0 0 460 435"
          preserveAspectRatio="xMidYMid meet"
          onMouseMove={handleSVGMouseMove}
          onMouseUp={handleSVGMouseUp}
          onMouseLeave={() => { handleSVGMouseUp(); setHoveredEdge(null); }}
          onClick={() => setSelectedNode(null)}
        >
          <defs>
            <marker
              id="kg-arrow"
              viewBox="0 0 8 8"
              refX="7"
              refY="4"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 7 4 L 0 7 z" fill="var(--graph-edge)" />
            </marker>
            <marker
              id="kg-arrow-active"
              viewBox="0 0 8 8"
              refX="7"
              refY="4"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 7 4 L 0 7 z" fill="var(--status-info)" />
            </marker>
          </defs>
          {/* Edges */}
          {liveEdges.map((edge, i) => {
            const f = pointFor(edge.from);
            const t = pointFor(edge.to);
            if (!f || !t) return null;
            const dx = t.x - f.x;
            const dy = t.y - f.y;
            const length = Math.hypot(dx, dy) || 1;
            const ux = dx / length;
            const uy = dy / length;
            const radius = 12;
            const x1 = f.x + ux * radius;
            const y1 = f.y + uy * radius;
            const x2 = t.x - ux * (radius + 4);
            const y2 = t.y - uy * (radius + 4);
            const edgeDimmed = isEdgeDimmed(edge);
            const edgeActive = selectedNode && !edgeDimmed;
            const isHoveredEdge = hoveredEdge === i;
            const emphasized = Boolean(edgeActive || isHoveredEdge);
            const along = 0.66;
            const lane = 14;
            const lx = x1 + (x2 - x1) * along - uy * lane;
            const ly = y1 + (y2 - y1) * along + ux * lane;
            const showLabel = liveEdges.length <= 14 || isHoveredEdge || edgeActive;
            const labelWidth = Math.max(28, edge.label.length * 4.6);
            return (
              <g key={`${edge.from}-${edge.label}-${edge.to}`} opacity={edgeDimmed ? 0.07 : 1}>
                <line
                  x1={x1} y1={y1}
                  x2={x2} y2={y2}
                  stroke={emphasized ? "var(--status-info)" : "var(--graph-edge)"}
                  strokeWidth={emphasized ? 2.25 : 1.75}
                  vectorEffect="non-scaling-stroke"
                  strokeLinecap="round"
                  markerEnd={emphasized ? "url(#kg-arrow-active)" : "url(#kg-arrow)"}
                />
                <line
                  x1={x1} y1={y1}
                  x2={x2} y2={y2}
                  stroke="transparent"
                  strokeWidth={12}
                  style={{ cursor: "default" }}
                  onMouseEnter={() => setHoveredEdge(i)}
                  onMouseLeave={() => setHoveredEdge(null)}
                />
                {edge.label && showLabel && (
                  <g style={{ pointerEvents: "none" }}>
                    <rect
                      x={lx - labelWidth / 2}
                      y={ly - 7}
                      width={labelWidth}
                      height={11}
                      rx={2}
                      fill="var(--surface-1)"
                      opacity={0.92}
                    />
                    <text
                      x={lx}
                      y={ly + 1}
                      textAnchor="middle"
                      fontSize={8}
                      fill={emphasized ? "var(--status-info)" : "var(--graph-edge)"}
                      fontFamily="monospace"
                    >
                      {edge.label}
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {/* Nodes */}
          {renderedNodes.map((node) => {
            const c = NODE_COLORS[node.type];
            const isSel = selectedNode === node.id;
            const isHov = hoveredNode === node.id;
            const isHighTrial = Boolean(highlightedNct && node.nctId === highlightedNct);
            const dimmed = isDimmed(node.id);
            return (
              <g
                key={node.id}
                opacity={dimmed ? 0.13 : 1}
                style={{ cursor: "grab" }}
                onMouseDown={(e) => handleNodeMouseDown(e, node.id)}
                onClick={(e) => handleNodeClick(e, node)}
                onMouseEnter={() => setHoveredNode(node.id)}
                onMouseLeave={() => setHoveredNode(null)}
              >
                <circle
                  cx={node.x} cy={node.y}
                  r={isSel ? 12 : isHighTrial ? 10 : 8}
                  fill={c.fill}
                  stroke={isSel || isHov || isHighTrial ? c.stroke : "var(--graph-node-border)"}
                  strokeWidth={isSel || isHighTrial ? 2 : 1}
                >
                  <title>{node.label}</title>
                </circle>
                <GraphNodeLabel node={node} active={isSel || isHov} color={c.text} />
              </g>
            );
          })}
        </svg>

        {/* Legend — compact corner overlay */}
        <div
          style={{
            position: "absolute",
            bottom: 8,
            right: 8,
            display: "flex",
            flexDirection: "column",
            gap: 3,
            padding: "4px 7px",
            background: "var(--surface-1)",
            borderRadius: 6,
            border: "1px solid var(--border)",
            boxShadow: "var(--shadow-xs)",
            pointerEvents: "none",
          }}
        >
          {(["patient", "condition", "medication", "lab", "trial"] as NodeType[]).map((type) => (
            <div key={type} style={{ display: "flex", alignItems: "center", gap: 4 }}>
              <div style={{ width: 5, height: 5, borderRadius: "50%", background: NODE_COLORS[type].stroke, flexShrink: 0 }} />
              <span style={{ fontFamily: "var(--text-mono)", fontSize: 8, color: "var(--text-secondary)" }}>{type}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Node detail panel */}
      {selectedNodeData && (
        <div
          style={{
            marginTop: 8,
            padding: "8px 10px",
            background: "var(--surface-2)",
            border: "1px solid var(--border)",
            borderRadius: 2,
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 5 }}>
            <span style={{ fontFamily: "var(--text-mono)", fontSize: 11, color: "var(--text-primary)" }}>
              {selectedNodeData.label}
            </span>
            <Tag minimal style={{ fontFamily: "var(--text-mono)", fontSize: 9 }}>
              {selectedNodeData.type}
            </Tag>
          </div>
          <div style={{ display: "flex", gap: 4, flexWrap: "wrap", alignItems: "center" }}>
            <span style={{ fontFamily: "var(--text-mono)", fontSize: 9, color: "var(--text-dim)" }}>
              connected:
            </span>
            {Array.from(connected).map((id) => {
              const n = liveNodes.find((x) => x.id === id);
              return n ? <Tag key={id} minimal style={{ fontSize: 9 }}>{n.label}</Tag> : null;
            })}
          </div>
          {selectedNodeData.nctId && (
            <div style={{ marginTop: 6 }}>
              <Tag
                intent={Intent.PRIMARY}
                minimal
                style={{ fontSize: 9, cursor: "pointer" }}
                onClick={() => onTrialClick?.(selectedNodeData.nctId!)}
              >
                jump to trial result →
              </Tag>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
