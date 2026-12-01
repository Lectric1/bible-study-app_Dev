// frontend/src/components/CovenantMapView.jsx
import { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import * as d3 from 'd3';
import {
    extractCovenantSubgraph,
    computeCovenantLayout,
    covenantStatusColor,
    layoutBounds,
    COVENANT_STATUS_COLORS,
} from '../utils/covenantMapUtils.js';
import { NODE_FILL, SELECTION_RING_COLOR, SELECTION_RING_WIDTH } from '../utils/graphConstants.js';

const HEXAGON_R = 28;
const RELATED_R = 10;

function hexagonPath(r) {
    const pts = [];
    for (let i = 0; i < 6; i++) {
        const angle = (Math.PI / 3) * i - Math.PI / 6;
        pts.push(`${r * Math.cos(angle)},${r * Math.sin(angle)}`);
    }
    return `M ${pts.join(' L ')} Z`;
}

export default function CovenantMapView({
    doc,
    selectedNodeIds,
    selectedEdgeIds,
    dimmedNodeIds,
    onSelectNode,
    onSelectEdge,
}) {
    const svgRef = useRef(null);
    const containerRef = useRef(null);
    const [hoverNode, setHoverNode] = useState(null);

    const subgraph = useMemo(() => extractCovenantSubgraph(doc), [doc]);
    const positions = useMemo(
        () => computeCovenantLayout(subgraph.covenants, doc.edges),
                              [subgraph.covenants, doc.edges]
    );
    const bounds = useMemo(() => layoutBounds(positions), [positions]);

    // Pre-compute related node positions: distribute around their connected covenant
    const relatedPositions = useMemo(() => {
        const map = new Map();
        // Group related nodes by which covenant they connect to
        const byCovenant = new Map();
        for (const node of subgraph.related) {
            const edge = subgraph.edges.find((e) => e.from === node.id || e.to === node.id);
            if (!edge) continue;
            const covenantId = edge.from === node.id ? edge.to : edge.from;
            if (!byCovenant.has(covenantId)) byCovenant.set(covenantId, []);
            byCovenant.get(covenantId).push(node.id);
        }
        // Assign positions: spread evenly around the covenant
        for (const [covenantId, nodeIds] of byCovenant) {
            const cPos = positions.get(covenantId);
            if (!cPos) continue;
            const n = nodeIds.length;
            nodeIds.forEach((nodeId, i) => {
                const angle = (2 * Math.PI * i) / n - Math.PI / 2;
                const offset = 75;
                map.set(nodeId, {
                    x: cPos.x + offset * Math.cos(angle),
                        y: cPos.y + offset * Math.sin(angle),
                });
            });
        }
        return map;
    }, [subgraph.related, subgraph.edges, positions]);

    // ─── D3 zoom/pan ───────────────────────────────────────────────────────
    useEffect(() => {
        const svg = d3.select(svgRef.current);
        const g = svg.select('g.zoom-layer');
        if (!g.node()) return;

        const zoom = d3.zoom()
        .scaleExtent([0.3, 4])
        .on('zoom', (event) => {
            g.attr('transform', event.transform);
        });

        svg.call(zoom);

        const container = containerRef.current;
        if (container) {
            const cw = container.clientWidth;
            const ch = container.clientHeight;
            const scale = Math.min(cw / bounds.width, ch / bounds.height, 2) * 0.85;
            const tx = (cw - bounds.width * scale) / 2;
            const ty = (ch - bounds.height * scale) / 2;
            svg.call(zoom.transform, d3.zoomIdentity.translate(tx, ty).scale(scale));
        }

        return () => { svg.on('.zoom', null); };
    }, [bounds.width, bounds.height]);

    const edgePath = useCallback((e) => {
        const from = positions.get(e.from) || relatedPositions.get(e.from);
        const to = positions.get(e.to) || relatedPositions.get(e.to);
        if (!from || !to) return '';
        const mx = (from.x + to.x) / 2;
        const my = (from.y + to.y) / 2;
        const dx = to.x - from.x;
        const dy = to.y - from.y;
        const cx = mx - dy * 0.15;
        const cy = my + dx * 0.15;
        return `M ${from.x} ${from.y} Q ${cx} ${cy} ${to.x} ${to.y}`;
    }, [positions, relatedPositions]);

    if (subgraph.covenants.length === 0) {
        return (
            <div className="flex h-full items-center justify-center">
            <div className="text-center">
            <p className="text-sm text-muted">No covenants found.</p>
            <p className="text-xs text-muted/60 mt-1">
            Add nodes with kind <code className="text-brass">covenant</code> in the Editor view.
            </p>
            </div>
            </div>
        );
    }

    return (
        <div className="flex flex-col h-full min-h-0">
        <div className="flex items-center gap-3 px-3 py-1.5 border-b border-rule shrink-0">
        <span className="text-xs text-parchment font-medium">Covenant Map</span>
        <span className="text-micro text-muted">
        {subgraph.covenants.length} covenants · {subgraph.related.length} related
        </span>
        <div className="flex-1" />
        <div className="flex items-center gap-2">
        {Object.entries(COVENANT_STATUS_COLORS).map(([status, color]) => (
            <span key={status} className="flex items-center gap-1 text-micro text-muted">
            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: color }} />
            {status}
            </span>
        ))}
        </div>
        </div>

        <div ref={containerRef} className="flex-1 overflow-hidden min-h-0 relative">
        <svg
        ref={svgRef}
        className="w-full h-full"
        viewBox={`${bounds.minX} ${bounds.minY} ${bounds.width} ${bounds.height}`}
        preserveAspectRatio="xMidYMid meet"
        >
        <g className="zoom-layer">
        {subgraph.edges.map((e) => {
            const isDimmed = (dimmedNodeIds?.has(e.from) || dimmedNodeIds?.has(e.to));
            const isSelected = selectedEdgeIds?.has(e.id);
            const opacity = isDimmed ? 0.1 : 1;
            const isPartOf = e.kind === 'part_of';
            const strokeColor = isPartOf ? '#6b7280' : NODE_FILL[e.kind] || '#6b7280';
            return (
                <g key={e.id} opacity={opacity}>
                <path
                d={edgePath(e)}
                fill="none"
                stroke="transparent"
                strokeWidth={12}
                className="cursor-pointer"
                onClick={(ev) => { ev.stopPropagation(); onSelectEdge?.(e.id); }}
                />
                {isSelected && (
                    <path
                    d={edgePath(e)}
                    fill="none"
                    stroke={SELECTION_RING_COLOR}
                    strokeWidth={5}
                    opacity={0.3}
                    style={{ pointerEvents: 'none' }}
                    />
                )}
                <path
                d={edgePath(e)}
                fill="none"
                stroke={strokeColor}
                strokeWidth={isSelected ? 3 : isPartOf ? 1.5 : 2}
                strokeDasharray={isPartOf ? '4,3' : 'none'}
                style={{ pointerEvents: 'none' }}
                />
                </g>
            );
        })}

        {subgraph.covenants.map((node) => {
            const pos = positions.get(node.id);
            if (!pos) return null;
            const color = covenantStatusColor(node);
            const isDimmed = dimmedNodeIds?.has(node.id);
            const isSelected = selectedNodeIds?.has(node.id);
            const opacity = isDimmed ? 0.15 : 1;

            return (
                <g
                key={node.id}
                transform={`translate(${pos.x}, ${pos.y})`}
                opacity={opacity}
                className="cursor-pointer"
                onClick={(ev) => { ev.stopPropagation(); onSelectNode?.(node.id); }}
                onMouseEnter={(ev) => {
                    const rect = containerRef.current?.getBoundingClientRect();
                    setHoverNode({ node, x: ev.clientX - (rect?.left || 0), y: ev.clientY - (rect?.top || 0) });
                }}
                onMouseLeave={() => setHoverNode(null)}
                >
                {isSelected && (
                    <path
                    d={hexagonPath(HEXAGON_R + 5)}
                    fill="none"
                    stroke={SELECTION_RING_COLOR}
                    strokeWidth={SELECTION_RING_WIDTH}
                    style={{ pointerEvents: 'none' }}
                    />
                )}
                <path
                d={hexagonPath(HEXAGON_R)}
                fill={color}
                fillOpacity={0.12}
                stroke={color}
                strokeWidth={2.5}
                />
                <circle r={4} cy={-HEXAGON_R * 0.5} fill={color} style={{ pointerEvents: 'none' }} />
                <text
                y={HEXAGON_R + 14}
                textAnchor="middle"
                fill="currentColor"
                style={{ pointerEvents: 'none', fontSize: 11 }}
                >
                {node.label}
                </text>
                {node.status && (
                    <text
                    y={4}
                    textAnchor="middle"
                    fill={color}
                    style={{ pointerEvents: 'none', fontSize: 9, fontWeight: 600 }}
                    >
                    {node.status}
                    </text>
                )}
                </g>
            );
        })}

        {subgraph.related.map((node) => {
            const pos = relatedPositions.get(node.id);
            if (!pos) return null;
            const fill = NODE_FILL[node.kind] || '#6b7280';
            const isDimmed = dimmedNodeIds?.has(node.id);
            const isSelected = selectedNodeIds?.has(node.id);
            const opacity = isDimmed ? 0.15 : 1;

            return (
                <g
                key={node.id}
                transform={`translate(${pos.x}, ${pos.y})`}
                opacity={opacity}
                className="cursor-pointer"
                onClick={(ev) => { ev.stopPropagation(); onSelectNode?.(node.id); }}
                >
                {isSelected && (
                    <circle r={RELATED_R + 3} fill="none" stroke={SELECTION_RING_COLOR} strokeWidth={SELECTION_RING_WIDTH} style={{ pointerEvents: 'none' }} />
                )}
                <circle r={RELATED_R} fill={fill} fillOpacity={0.15} stroke={fill} strokeWidth={1.5} />
                <text y={RELATED_R + 12} textAnchor="middle" fill="currentColor" style={{ pointerEvents: 'none', fontSize: 10 }}>
                {node.label}
                </text>
                </g>
            );
        })}
        </g>
        </svg>

        {hoverNode && (
            <div
            className="absolute z-20 bg-ink border border-rule rounded p-2.5 text-xs pointer-events-none max-w-72 shadow-lg"
            style={{
                left: Math.min(hoverNode.x + 14, (containerRef.current?.clientWidth || 400) - 290),
                       top: Math.min(hoverNode.y + 14, (containerRef.current?.clientHeight || 300) - 200),
            }}
            >
            <div className="flex items-center gap-1.5 mb-1">
            <span className="text-micro px-1 rounded" style={{ backgroundColor: `${covenantStatusColor(hoverNode.node)}20`, color: covenantStatusColor(hoverNode.node) }}>
            {hoverNode.node.kind}
            </span>
            <span className="text-parchment font-medium">{hoverNode.node.label}</span>
            </div>
            {hoverNode.node.status && (
                <div className="text-muted mb-1">Status: <span className="text-parchment">{hoverNode.node.status}</span></div>
            )}
            {hoverNode.node.terms?.promise && (
                <div className="text-parchment/80 italic">"{hoverNode.node.terms.promise}"</div>
            )}
            {hoverNode.node.terms?.condition && (
                <div className="text-muted mt-0.5">Condition: {hoverNode.node.terms.condition}</div>
            )}
            {hoverNode.node.time?.derived?.start != null && (
                <div className="text-muted mt-1">
                {hoverNode.node.time.derived.start} – {hoverNode.node.time.derived.end || '?'}
                {hoverNode.node.time.derived.chronology && ` (${hoverNode.node.time.derived.chronology})`}
                </div>
            )}
            </div>
        )}
        </div>

        <div className="flex items-center gap-3 px-3 py-1 border-t border-rule text-micro text-muted shrink-0">
        <span>{subgraph.covenants.length} covenants · {subgraph.edges.length} edges</span>
        <span>Scroll to zoom · Drag to pan</span>
        </div>
        </div>
    );
}
