// frontend/src/components/ProphecyChainView.jsx
import { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import * as d3 from 'd3';
import { computeProphecyLayout } from '../utils/prophecyChainUtils.js';
import { NODE_FILL, NODE_SHAPE, NODE_RADIUS, EDGE_COLORS, SELECTION_RING_COLOR, SELECTION_RING_WIDTH, ARROW_SIZE } from '../utils/graphConstants.js';

const LAYER_GAP = 180;
const NODE_GAP = 60;
const PADDING = 60;

const EDGE_KIND_COLORS = {
    prophesies: '#7c3aed',
    fulfills: '#059669',
    types: '#2563eb',
};

// ─── Node shape drawing (SVG path) ───────────────────────────────────────────

function nodePath(kind, r) {
    switch (NODE_SHAPE[kind]) {
        case 'circle':
            return `M ${-r} 0 A ${r} ${r} 0 1 0 ${r} 0 A ${r} ${r} 0 1 0 ${-r} 0 Z`;
        case 'circleDot':
            return `M ${-r} 0 A ${r} ${r} 0 1 0 ${r} 0 A ${r} ${r} 0 1 0 ${-r} 0 Z`;
        case 'circleDashed':
            return `M ${-r} 0 A ${r} ${r} 0 1 0 ${r} 0 A ${r} ${r} 0 1 0 ${-r} 0 Z`;
        case 'diamond': {
            const d = r * 1.3;
            return `M 0 ${-d} L ${d} 0 L 0 ${d} L ${-d} 0 Z`;
        }
        case 'hexagon': {
            const pts = [];
            for (let i = 0; i < 6; i++) {
                const angle = (Math.PI / 3) * i - Math.PI / 6;
                pts.push(`${r * Math.cos(angle)},${r * Math.sin(angle)}`);
            }
            return `M ${pts.join(' L ')} Z`;
        }
        case 'triangle': {
            const h = r * 1.4;
            return `M 0 ${-h} L ${r} ${h * 0.7} L ${-r} ${h * 0.7} Z`;
        }
        case 'roundedRect':
        case 'roundedRectWide': {
            const w = r * 1.8, h = r * 0.8, cr = 3;
            return `M ${-w + cr} ${-h} L ${w - cr} ${-h} Q ${w} ${-h} ${w} ${-h + cr} L ${w} ${h - cr} Q ${w} ${h} ${w - cr} ${h} L ${-w + cr} ${h} Q ${-w} ${h} ${-w} ${h - cr} L ${-w} ${-h + cr} Q ${-w} ${-h} ${-w + cr} ${-h} Z`;
        }
        case 'roundedRectTall': {
            const w = r * 1.2, h = r * 1.6, cr = 3;
            return `M ${-w + cr} ${-h} L ${w - cr} ${-h} Q ${w} ${-h} ${w} ${-h + cr} L ${w} ${h - cr} Q ${w} ${h} ${w - cr} ${h} L ${-w + cr} ${h} Q ${-w} ${h} ${-w} ${h - cr} L ${-w} ${-h + cr} Q ${-w} ${-h} ${-w + cr} ${-h} Z`;
        }
        default:
            return `M ${-r} 0 A ${r} ${r} 0 1 0 ${r} 0 A ${r} ${r} 0 1 0 ${-r} 0 Z`;
    }
}

// ─── Main Component ──────────────────────────────────────────────────────────

export default function ProphecyChainView({
    doc,
    selectedNodeIds,
    selectedEdgeIds,
    dimmedNodeIds,
    dimmedEdgeIds,
    onSelectNode,
    onSelectEdge,
}) {
    const svgRef = useRef(null);
    const containerRef = useRef(null);
    const [hoverInfo, setHoverInfo] = useState(null); // { edge, x, y }

    // ─── Layout (computed once per doc change) ─────────────────────────────
    const layout = useMemo(() => computeProphecyLayout(doc), [doc]);

    const nodePositions = useMemo(() => {
        const pos = new Map();
        for (const node of layout.nodes) {
            const layer = layout.layers.get(node.id) || 0;
            const withinLayer = layout.positions.get(node.id) || 0;
            const x = PADDING + layer * LAYER_GAP;
            const y = PADDING + withinLayer * NODE_GAP;
            pos.set(node.id, { x, y });
        }
        return pos;
    }, [layout]);

    const width = useMemo(() => {
        let max = 0;
        for (const { x } of nodePositions.values()) {
            if (x + PADDING > max) max = x + PADDING;
        }
        return Math.max(max, 600);
    }, [nodePositions]);

    const height = useMemo(() => {
        let max = 0;
        for (const { y } of nodePositions.values()) {
            if (y + PADDING > max) max = y + PADDING;
        }
        return Math.max(max, 400);
    }, [nodePositions]);

    // ─── D3 zoom/pan ───────────────────────────────────────────────────────
    useEffect(() => {
        const svg = d3.select(svgRef.current);
        const g = svg.select('g.zoom-layer');
        if (!g.node()) return;

        const zoom = d3.zoom()
            .scaleExtent([0.2, 4])
            .on('zoom', (event) => {
                g.attr('transform', event.transform);
            });

        svg.call(zoom);

        // Fit to content on mount
        const container = containerRef.current;
        if (container) {
            const cw = container.clientWidth;
            const ch = container.clientHeight;
            const scale = Math.min(cw / width, ch / height, 1.5) * 0.9;
            const tx = (cw - width * scale) / 2;
            const ty = (ch - height * scale) / 2;
            svg.call(zoom.transform, d3.zoomIdentity.translate(tx, ty).scale(scale));
        }

        return () => {
            svg.on('.zoom', null);
        };
    }, [width, height]);

    // ─── Edge path (bezier) ────────────────────────────────────────────────
    const edgePath = useCallback((e) => {
        const from = nodePositions.get(e.from);
        const to = nodePositions.get(e.to);
        if (!from || !to) return '';
        const dx = to.x - from.x;
        const cp1x = from.x + dx * 0.4;
        const cp2x = from.x + dx * 0.6;
        return `M ${from.x} ${from.y} C ${cp1x} ${from.y}, ${cp2x} ${to.y}, ${to.x} ${to.y}`;
    }, [nodePositions]);

    // ─── Empty state ───────────────────────────────────────────────────────
    if (layout.nodes.length === 0) {
        return (
            <div className="flex h-full items-center justify-center">
                <div className="text-center">
                    <p className="text-sm text-muted">No prophecy edges found.</p>
                    <p className="text-xs text-muted/60 mt-1">
                        Add <code className="text-brass">prophesies</code>, <code className="text-brass">fulfills</code>, or <code className="text-brass">types</code> edges.
                    </p>
                </div>
            </div>
        );
    }

    // ─── Render ────────────────────────────────────────────────────────────
    return (
        <div className="flex flex-col h-full min-h-0">
            {/* Toolbar */}
            <div className="flex items-center gap-3 px-3 py-1.5 border-b border-rule shrink-0">
                <span className="text-xs text-parchment font-medium">Prophecy Chain</span>
                <span className="text-micro text-muted">
                    {layout.nodes.length} nodes · {layout.edges.length} edges · longest chain: {layout.longestChain}
                </span>
                {layout.hasCycle && (
                    <span className="text-micro text-amber-500">
                        ⚠ Cycle detected — edge "{layout.cycleEdge?.id}" excluded
                    </span>
                )}
                <div className="flex-1" />
                {/* Legend */}
                <div className="flex items-center gap-2">
                    {Object.entries(EDGE_KIND_COLORS).map(([kind, color]) => (
                        <span key={kind} className="flex items-center gap-1 text-micro text-muted">
                            <span className="w-3 h-0.5 rounded" style={{ backgroundColor: color }} />
                            {kind}
                        </span>
                    ))}
                </div>
            </div>

            {/* SVG canvas */}
            <div ref={containerRef} className="flex-1 overflow-hidden min-h-0 relative">
                <svg
                    ref={svgRef}
                    className="w-full h-full"
                    viewBox={`0 0 ${width} ${height}`}
                    preserveAspectRatio="xMidYMid meet"
                >
                    <defs>
                        {Object.entries(EDGE_KIND_COLORS).map(([kind, color]) => (
                            <marker
                                key={kind}
                                id={`arrow-${kind}`}
                                viewBox="0 0 10 10"
                                refX="10"
                                refY="5"
                                markerWidth={ARROW_SIZE}
                                markerHeight={ARROW_SIZE}
                                orient="auto-start-reverse"
                            >
                                <path d="M 0 0 L 10 5 L 0 10 Z" fill={color} />
                            </marker>
                        ))}
                    </defs>
                    <g className="zoom-layer">
                        {/* Edges */}
                        {layout.edges.map((e) => {
                            const color = EDGE_KIND_COLORS[e.kind] || '#6b7280';
                            const isDimmed = dimmedEdgeIds?.has(e.id);
                            const isSelected = selectedEdgeIds?.has(e.id);
                            const opacity = isDimmed ? 0.1 : 1;
                            return (
                                <g key={e.id} opacity={opacity}>
                                    {/* Hit area */}
                                    <path
                                        d={edgePath(e)}
                                        fill="none"
                                        stroke="transparent"
                                        strokeWidth={12}
                                        className="cursor-pointer"
                                        onClick={(ev) => { ev.stopPropagation(); onSelectEdge?.(e.id); }}
                                        onMouseEnter={(ev) => {
                                            const rect = containerRef.current?.getBoundingClientRect();
                                            setHoverInfo({ edge: e, x: ev.clientX - (rect?.left || 0), y: ev.clientY - (rect?.top || 0) });
                                        }}
                                        onMouseLeave={() => setHoverInfo(null)}
                                    />
                                    {/* Selection glow */}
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
                                    {/* Visible path */}
                                    <path
                                        d={edgePath(e)}
                                        fill="none"
                                        stroke={color}
                                        strokeWidth={isSelected ? 3 : 2}
                                        markerEnd={`url(#arrow-${e.kind})`}
                                        style={{ pointerEvents: 'none' }}
                                    />
                                </g>
                            );
                        })}

                        {/* Nodes */}
                        {layout.nodes.map((node) => {
                            const pos = nodePositions.get(node.id);
                            if (!pos) return null;
                            const r = NODE_RADIUS[node.kind] || 8;
                            const fill = NODE_FILL[node.kind] || '#6b7280';
                            const isDimmed = dimmedNodeIds?.has(node.id);
                            const isSelected = selectedNodeIds?.has(node.id);
                            const opacity = isDimmed ? 0.15 : 1;
                            const isDashed = NODE_SHAPE[node.kind] === 'circleDashed';

                            return (
                                <g
                                    key={node.id}
                                    transform={`translate(${pos.x}, ${pos.y})`}
                                    opacity={opacity}
                                    className="cursor-pointer"
                                    onClick={(ev) => { ev.stopPropagation(); onSelectNode?.(node.id); }}
                                >
                                    {/* Selection ring */}
                                    {isSelected && (
                                        <circle
                                            r={r + 4}
                                            fill="none"
                                            stroke={SELECTION_RING_COLOR}
                                            strokeWidth={SELECTION_RING_WIDTH}
                                            style={{ pointerEvents: 'none' }}
                                        />
                                    )}
                                    {/* Node shape */}
                                    <path
                                        d={nodePath(node.kind, r)}
                                        fill={fill}
                                        fillOpacity={0.15}
                                        stroke={fill}
                                        strokeWidth={2}
                                        strokeDasharray={isDashed ? '3,2' : 'none'}
                                    />
                                    {/* Inner dot for person */}
                                    {NODE_SHAPE[node.kind] === 'circleDot' && (
                                        <circle r={3} fill={fill} style={{ pointerEvents: 'none' }} />
                                    )}
                                    {/* Label */}
                                    <text
                                        y={r + 14}
                                        textAnchor="middle"
                                        className="text-xs"
                                        fill="currentColor"
                                        style={{ pointerEvents: 'none', fontSize: 11 }}
                                    >
                                        {node.label}
                                    </text>
                                </g>
                            );
                        })}
                    </g>
                </svg>

                {/* Hover tooltip */}
                {hoverInfo && (
                    <div
                        className="absolute z-20 bg-ink border border-rule rounded px-2 py-1.5 text-xs pointer-events-none max-w-60"
                        style={{ left: hoverInfo.x + 12, top: hoverInfo.y + 12 }}
                    >
                        <div className="text-parchment font-medium">
                            {hoverInfo.edge.kind}
                        </div>
                        <div className="text-muted">
                            {doc.nodes.find((n) => n.id === hoverInfo.edge.from)?.label} →{' '}
                            {doc.nodes.find((n) => n.id === hoverInfo.edge.to)?.label}
                        </div>
                        {hoverInfo.edge.confidence && (
                            <div className="text-muted/60">{hoverInfo.edge.confidence}</div>
                        )}
                        {hoverInfo.edge.claim && (
                            <div className="text-parchment/70 italic mt-0.5">"{hoverInfo.edge.claim}"</div>
                        )}
                    </div>
                )}
            </div>

            {/* Status bar */}
            <div className="flex items-center gap-3 px-3 py-1 border-t border-rule text-micro text-muted shrink-0">
                <span>{layout.nodes.length} nodes · {layout.edges.length} edges</span>
                <span>Scroll to zoom · Drag to pan</span>
            </div>
        </div>
    );
}
