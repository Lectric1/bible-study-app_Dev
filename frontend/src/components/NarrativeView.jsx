// frontend/src/components/NarrativeView.jsx
import { useState, useCallback, useMemo, useRef } from 'react';
import { GripVertical, Lock } from 'lucide-react';
import { getCardSections } from '../utils/cardSections.js';
import { sortByDisplayOrder, computeNarrativeGaps } from '../utils/narrativeUtils.js';

const KIND_COLORS = {
    event: '#2563eb', span: '#3b82f6', person: '#7c3aed',
    place: '#059669', covenant: '#d97706', book: '#6b7280',
    political: '#dc2626', theme: '#6b7280', period: '#4b5563',
};

const KIND_LABELS = {
    event: 'Event', span: 'Span', person: 'Person', place: 'Place',
    covenant: 'Covenant', book: 'Book', political: 'Political',
    theme: 'Theme', period: 'Period',
};

// ─── Card ────────────────────────────────────────────────────────────────────

function NarrativeCard({ node, gapLabel, connectedEdges, nodeLabelMap, locked, onSelect, onDragStart, onDragOver, onDrop, isDragOver, isDragging }) {
    const sections = getCardSections(node, connectedEdges, nodeLabelMap);

    return (
        <div
            className={`relative rounded border transition-colors ${
                isDragging ? 'opacity-50 border-brass' :
                isDragOver ? 'border-brass bg-brass/5' :
                'border-rule hover:border-muted/40'
            } ${locked ? 'opacity-80' : ''}`}
            style={{ borderLeftWidth: 3, borderLeftColor: KIND_COLORS[node.kind] || '#6b7280' }}
            onDragOver={(e) => onDragOver(e, node.id)}
            onDrop={(e) => onDrop(e, node.id)}
            onDragStart={(e) => onDragStart(e, node.id)}
            draggable={!locked}
        >
            {/* Gap label */}
            {gapLabel && (
                <div className="absolute -top-3 left-4 bg-ink px-1.5 py-0.5 rounded text-micro text-brass">
                    {gapLabel}
                </div>
            )}

            {/* Drag handle */}
            {!locked && (
                <div className="absolute top-1.5 right-1.5 text-muted/30 cursor-grab active:cursor-grabbing">
                    <GripVertical size={12} />
                </div>
            )}
            {locked && (
                <div className="absolute top-1.5 right-1.5 text-brass/60">
                    <Lock size={10} />
                </div>
            )}

            {/* Card body */}
            <div
                className="px-3 py-2 cursor-pointer"
                onClick={() => onSelect(node.id)}
            >
                {/* Header */}
                <div className="flex items-center gap-2 mb-1">
                    <span
                        className="text-micro px-1.5 py-0.5 rounded font-medium"
                        style={{ backgroundColor: `${KIND_COLORS[node.kind] || '#6b7280'}20`, color: KIND_COLORS[node.kind] || '#6b7280' }}
                    >
                        {KIND_LABELS[node.kind] || node.kind}
                    </span>
                    <span className="text-sm text-parchment font-medium truncate">{node.label}</span>
                    {node.subtype && (
                        <span className="text-micro text-muted px-1 rounded bg-ink/30">{node.subtype}</span>
                    )}
                </div>

                {/* Time line */}
                {node.time?.derived?.start != null && (
                    <div className="text-xs text-muted mb-1">
                        {node.time.derived.end != null
                            ? `${node.time.derived.start} – ${node.time.derived.end}`
                            : `${node.time.derived.start}`}
                        {node.time.derived.chronology && (
                            <span className="text-muted/60 ml-1">({node.time.derived.chronology})</span>
                        )}
                    </div>
                )}

                {/* Sections (compact) */}
                {sections.map((section) => (
                    <div key={section.title} className="mb-1">
                        <div className="text-micro text-muted/60 uppercase tracking-wide">{section.title}</div>
                        {section.fields.slice(0, 3).map((f, i) => (
                            <div key={i} className="text-xs text-parchment/80 truncate">
                                <span className="text-muted">{f.label}:</span> {f.value}
                            </div>
                        ))}
                        {section.fields.length > 3 && (
                            <div className="text-micro text-muted/40">+{section.fields.length - 3} more</div>
                        )}
                    </div>
                ))}
            </div>
        </div>
    );
}

// ─── Main Component ──────────────────────────────────────────────────────────

export default function NarrativeView({
    doc,
    dispatch,
    selection,
    select,
    dimmedIds,
    searchOpen,
}) {
    const [dragNodeId, setDragNodeId] = useState(null);
    const [dragOverId, setDragOverId] = useState(null);
    const scrollRef = useRef(null);

    // ─── Derived ───────────────────────────────────────────────────────────
    const allSorted = useMemo(() => sortByDisplayOrder(doc.nodes), [doc.nodes]);

    // Hide (not dim) non-matching items in narrative view
    const visibleNodes = useMemo(() => {
        if (!searchOpen || !dimmedIds || dimmedIds.size === 0) return allSorted;
        return allSorted.filter((n) => !dimmedIds.has(n.id));
    }, [allSorted, searchOpen, dimmedIds]);

    const gaps = useMemo(() => computeNarrativeGaps(visibleNodes), [visibleNodes]);

    const nodeLabelMap = useMemo(
        () => new Map(doc.nodes.map((n) => [n.id, n.label])),
        [doc.nodes]
    );

    const nodeEdgesMap = useMemo(() => {
        const map = new Map();
        for (const e of doc.edges) {
            if (!map.has(e.from)) map.set(e.from, []);
            if (!map.has(e.to)) map.set(e.to, []);
            map.get(e.from).push(e);
            map.get(e.to).push(e);
        }
        return map;
    }, [doc.edges]);

    const lockedIds = useMemo(
        () => new Set(doc.nodes.filter((n) => n.locked).map((n) => n.id)),
        [doc.nodes]
    );

    const selectedIds = new Set(selection.nodeIds);

    // ─── DnD handlers ──────────────────────────────────────────────────────
    const handleDragStart = useCallback((e, nodeId) => {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', nodeId);
        setDragNodeId(nodeId);
    }, []);

    const handleDragOver = useCallback((e, overId) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        setDragOverId(overId);
    }, []);

    const handleDrop = useCallback((e, targetId) => {
        e.preventDefault();
        const sourceId = dragNodeId;
        setDragNodeId(null);
        setDragOverId(null);
        if (!sourceId || sourceId === targetId) return;

        // Compute new order
        const currentOrder = visibleNodes.map((n) => n.id);
        const fromIdx = currentOrder.indexOf(sourceId);
        const toIdx = currentOrder.indexOf(targetId);
        if (fromIdx === -1 || toIdx === -1) return;

        const newOrder = [...currentOrder];
        newOrder.splice(fromIdx, 1);
        newOrder.splice(toIdx, 0, sourceId);

        // Compute patches (only items that changed position)
        const patches = [];
        for (let i = 0; i < newOrder.length; i++) {
            if (newOrder[i] !== currentOrder[i]) {
                patches.push({ id: newOrder[i], oldValue: i + 1 });
            }
        }
        if (!patches.length) return;

        // Dispatch as batch.update with per-item values
        // We need to dispatch one batch.update per changed item since batch.update
        // applies a single value to all. Instead, dispatch individual node.update
        // commands wrapped in a single logical operation.
        // Simplest: dispatch one node.update per changed item (each is undoable).
        // For a single undo step, we'd need a new command type. For now,
        // dispatch individually — user can Ctrl+Z multiple times.
        for (let i = 0; i < newOrder.length; i++) {
            if (newOrder[i] !== currentOrder[i]) {
                dispatch({ type: 'node.update', id: newOrder[i], fields: 'displayOrder', value: i + 1 });
            }
        }
    }, [dragNodeId, visibleNodes, dispatch]);

    const handleDragEnd = useCallback(() => {
        setDragNodeId(null);
        setDragOverId(null);
    }, []);

    // ─── Empty state ───────────────────────────────────────────────────────
    if (visibleNodes.length === 0) {
        return (
            <div className="flex h-full items-center justify-center">
                <div className="text-center">
                    <p className="text-sm text-muted">No items to display.</p>
                    <p className="text-xs text-muted/60 mt-1">
                        {doc.nodes.length === 0
                            ? 'Add nodes in the Editor view.'
                            : 'All items are filtered out. Clear search/filters to see content.'}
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
                <span className="text-xs text-parchment font-medium">Narrative</span>
                <span className="text-micro text-muted">
                    {visibleNodes.length} item{visibleNodes.length !== 1 ? 's' : ''}
                </span>
                <div className="flex-1" />
                <span className="text-micro text-muted/60">Drag cards to reorder</span>
            </div>

            {/* Cards scroll area */}
            <div ref={scrollRef} className="flex-1 overflow-y-auto min-h-0 px-4 py-3 space-y-4">
                {visibleNodes.map((node, i) => (
                    <NarrativeCard
                        key={node.id}
                        node={node}
                        gapLabel={gaps[i]?.label || null}
                        connectedEdges={nodeEdgesMap.get(node.id) || []}
                        nodeLabelMap={nodeLabelMap}
                        locked={lockedIds.has(node.id)}
                        onSelect={(id) => select([id], [])}
                        onDragStart={handleDragStart}
                        onDragOver={handleDragOver}
                        onDrop={handleDrop}
                        isDragOver={dragOverId === node.id && dragNodeId !== node.id}
                        isDragging={dragNodeId === node.id}
                    />
                ))}
            </div>

            {/* Status bar */}
            <div className="flex items-center gap-3 px-3 py-1 border-t border-rule text-micro text-muted shrink-0">
                <span>{visibleNodes.length} of {doc.nodes.length} items</span>
                {selectedIds.size > 0 && <span className="text-brass">{selectedIds.size} selected</span>}
            </div>
        </div>
    );
}
