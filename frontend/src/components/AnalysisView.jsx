// frontend/src/components/AnalysisView.jsx
import { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { computeAnalysis } from '../utils/graphMetrics.js';
import { NODE_FILL } from '../utils/graphConstants.js';

// ─── Metric Card ─────────────────────────────────────────────────────────────

function MetricCard({ label, value, sub }) {
    return (
        <div className="bg-ink/30 rounded p-3 border border-rule/30">
            <div className="text-micro text-muted uppercase tracking-wide">{label}</div>
            <div className="text-lg text-parchment font-medium mt-0.5">{value}</div>
            {sub && <div className="text-micro text-muted/60 mt-0.5">{sub}</div>}
        </div>
    );
}

// ─── Main Component ──────────────────────────────────────────────────────────

export default function AnalysisView({
    doc,
    selectedNodeIds,
    onSelectNode,
}) {
    const [cytoscapeLoaded, setCytoscapeLoaded] = useState(false);
    const [highlightMode, setHighlightMode] = useState('degree'); // 'degree' | 'betweenness' | 'component'
    const containerRef = useRef(null);
    const cyRef = useRef(null);

    // ─── Metrics (computed synchronously — fine for <2k nodes) ─────────────
    const metrics = useMemo(() => computeAnalysis(doc), [doc]);

    const nodeLabelMap = useMemo(
        () => new Map(doc.nodes.map((n) => [n.id, n.label])),
        [doc.nodes]
    );

    // ─── Cytoscape (lazy-loaded) ───────────────────────────────────────────
    useEffect(() => {
        let cancelled = false;
        let cy = null;

        async function init() {
            const cytoscape = (await import('cytoscape')).default;
            if (cancelled || !containerRef.current) return;
            setCytoscapeLoaded(true);

            // Build elements
            const elements = [
                ...doc.nodes.map((n) => ({
                    data: { id: n.id, label: n.label, kind: n.kind },
                    classes: n.kind,
                })),
                ...doc.edges.map((e) => ({
                    data: { id: e.id, source: e.from, target: e.to, kind: e.kind },
                    classes: e.kind,
                })),
            ];

            cy = cytoscape({
                container: containerRef.current,
                elements,
                style: [
                    {
                        selector: 'node',
                        style: {
                            'background-color': (ele) => NODE_FILL[ele.data('kind')] || '#6b7280',
                            label: 'data(label)',
                            'font-size': 10,
                            'text-valign': 'bottom',
                            'text-margin-y': 4,
                            width: 18,
                            height: 18,
                            color: '#e5e7eb',
                            'text-color': '#e5e7eb',
                            'text-outline-color': '#1f2937',
                        },
                    },
                    {
                        selector: 'edge',
                        style: {
                            width: 1.5,
                            'line-color': '#4b5563',
                            'target-arrow-color': '#4b5563',
                            'target-arrow-shape': 'triangle',
                            'curve-style': 'bezier',
                            'arrow-scale': 0.7,
                        },
                    },
                    {
                        selector: '.highlight',
                        style: {
                            'background-color': '#b45309',
                            width: 24,
                            height: 24,
                            'border-width': 2,
                            'border-color': '#f59e0b',
                        },
                    },
                ],
                layout: { name: 'cose', animate: false, padding: 30 },
                minZoom: 0.2,
                maxZoom: 4,
            });

            cyRef.current = cy;

            cy.on('tap', 'node', (evt) => {
                onSelectNode?.(evt.target.id());
            });

            // Apply initial highlight
            applyHighlight(cy, highlightMode, metrics);
        }

        init();

        return () => {
            cancelled = true;
            if (cy) {
                cy.destroy();
                cyRef.current = null;
            }
        };
    }, [doc]); // eslint-disable-line react-hooks/exhaustive-deps

    // ─── Highlight logic ───────────────────────────────────────────────────
    const applyHighlight = useCallback((cy, mode, m) => {
        cy.nodes().removeClass('highlight');
        if (mode === 'degree') {
            const topIds = new Set(m.topDegree.map((d) => d.id));
            cy.nodes().forEach((n) => {
                if (topIds.has(n.id())) n.addClass('highlight');
            });
        } else if (mode === 'betweenness') {
            const topIds = new Set(m.topBetweenness.map((b) => b.id));
            cy.nodes().forEach((n) => {
                if (topIds.has(n.id())) n.addClass('highlight');
            });
        } else if (mode === 'component') {
            // Highlight the largest component
            if (m.components.length > 1) {
                const largest = [...m.components].sort((a, b) => b.length - a.length)[0];
                const ids = new Set(largest);
                cy.nodes().forEach((n) => {
                    if (ids.has(n.id())) n.addClass('highlight');
                });
            }
        }
    }, []);

    // Re-apply highlight when mode changes
    useEffect(() => {
        if (cyRef.current) applyHighlight(cyRef.current, highlightMode, metrics);
    }, [highlightMode, metrics, applyHighlight]);

    // ─── Empty state ───────────────────────────────────────────────────────
    if (doc.nodes.length === 0) {
        return (
            <div className="flex h-full items-center justify-center">
                <div className="text-center">
                    <p className="text-sm text-muted">No nodes to analyze.</p>
                    <p className="text-xs text-muted/60 mt-1">Add nodes in the Editor view.</p>
                </div>
            </div>
        );
    }

    // ─── Render ────────────────────────────────────────────────────────────
    return (
        <div className="flex flex-col h-full min-h-0">
            {/* Toolbar */}
            <div className="flex items-center gap-3 px-3 py-1.5 border-b border-rule shrink-0">
                <span className="text-xs text-parchment font-medium">Analysis</span>
                <div className="flex-1" />
                <label className="text-micro text-muted">Highlight:</label>
                <select
                    className="text-xs bg-ink border border-rule rounded px-1.5 py-0.5 text-parchment focus:outline-none focus:border-brass"
                    value={highlightMode}
                    onChange={(e) => setHighlightMode(e.target.value)}
                >
                    <option value="degree">Top degree</option>
                    <option value="betweenness">Top betweenness</option>
                    <option value="component">Largest component</option>
                </select>
            </div>

            {/* Content: metrics left + graph right */}
            <div className="flex flex-1 min-h-0">
                {/* Metrics panel */}
                <div className="w-64 border-r border-rule overflow-y-auto p-3 space-y-3 shrink-0">
                    <div className="grid grid-cols-2 gap-2">
                        <MetricCard label="Nodes" value={metrics.nodeCount} />
                        <MetricCard label="Edges" value={metrics.edgeCount} />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                        <MetricCard label="Density" value={metrics.density.toFixed(3)} />
                        <MetricCard
                            label="Components"
                            value={metrics.componentCount}
                            sub={metrics.componentCount > 1 ? 'disconnected' : 'connected'}
                        />
                    </div>
                    <MetricCard
                        label="Longest chain"
                        value={`${metrics.longestChain.length} nodes`}
                        sub={metrics.longestChain.path.length > 1
                            ? `${nodeLabelMap.get(metrics.longestChain.path[0])} → ${nodeLabelMap.get(metrics.longestChain.path[metrics.longestChain.path.length - 1])}`
                            : 'single node'}
                    />

                    {/* Top degree */}
                    <div>
                        <div className="text-micro text-muted uppercase tracking-wide mb-1">Top by degree</div>
                        {metrics.topDegree.map((d, i) => (
                            <div key={d.id} className="flex items-center gap-2 text-xs py-0.5">
                                <span className="text-muted w-3">{i + 1}.</span>
                                <span className="text-parchment truncate flex-1">{nodeLabelMap.get(d.id) || d.id}</span>
                                <span className="text-brass">{d.total}</span>
                            </div>
                        ))}
                    </div>

                    {/* Top betweenness */}
                    <div>
                        <div className="text-micro text-muted uppercase tracking-wide mb-1">Top by betweenness</div>
                        {metrics.topBetweenness.map((b, i) => (
                            <div key={b.id} className="flex items-center gap-2 text-xs py-0.5">
                                <span className="text-muted w-3">{i + 1}.</span>
                                <span className="text-parchment truncate flex-1">{nodeLabelMap.get(b.id) || b.id}</span>
                                <span className="text-brass">{b.score.toFixed(1)}</span>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Cytoscape graph */}
                <div className="flex-1 min-h-0 relative bg-ink/10">
                    {!cytoscapeLoaded && (
                        <div className="absolute inset-0 flex items-center justify-center">
                            <span className="text-xs text-muted animate-pulse">Loading graph…</span>
                        </div>
                    )}
                    <div ref={containerRef} className="w-full h-full" />
                </div>
            </div>

            {/* Status bar */}
            <div className="flex items-center gap-3 px-3 py-1 border-t border-rule text-micro text-muted shrink-0">
                <span>{metrics.nodeCount} nodes · {metrics.edgeCount} edges</span>
                <span>Click node to select</span>
            </div>
        </div>
    );
}
