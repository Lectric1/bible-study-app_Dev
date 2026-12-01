import { X, AlertTriangle } from 'lucide-react';

/**
 * Modal confirm dialog for deleting nodes/edges.
 *
 * Props:
 *   items           – Array<{ id, label, kind, type: 'node'|'edge' }>
 *                     The explicitly selected items being deleted.
 *   cascadingEdges  – Array<{ id, from, to, kind, fromLabel, toLabel }>
 *                     Connected edges that will be removed as a side-effect
 *                     of deleting the selected nodes.
 *   onConfirm       – () => void
 *   onCancel        – () => void
 */
export default function DeleteConfirmDialog({ items, cascadingEdges = [], onConfirm, onCancel }) {
    const nodeCount = items.filter((i) => i.type === 'node').length;
    const edgeCount = items.filter((i) => i.type === 'edge').length;
    const total = nodeCount + edgeCount + cascadingEdges.length;

    // Close on Escape
    const handleKeyDown = (e) => {
        if (e.key === 'Escape') onCancel();
    };

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
            onKeyDown={handleKeyDown}
            tabIndex={-1}
            ref={(el) => el?.focus()}
        >
            <div className="bg-panel border border-rule rounded-lg shadow-xl max-w-md w-full mx-4">
                {/* Header */}
                <div className="flex items-center justify-between px-4 py-2 border-b border-rule">
                    <div className="flex items-center gap-2">
                        <AlertTriangle size={14} className="text-red-500" />
                        <span className="text-sm font-medium text-parchment">
                            Delete {total} item{total !== 1 ? 's' : ''}?
                        </span>
                    </div>
                    <button
                        onClick={onCancel}
                        className="text-muted hover:text-parchment"
                        aria-label="Close"
                    >
                        <X size={14} />
                    </button>
                </div>

                {/* Body */}
                <div className="px-4 py-3 max-h-56 overflow-y-auto">
                    {/* Summary line */}
                    <p className="text-xs text-parchment/70 mb-2">
                        {nodeCount > 0 && `${nodeCount} node${nodeCount > 1 ? 's' : ''}`}
                        {nodeCount > 0 && edgeCount > 0 && ', '}
                        {edgeCount > 0 && `${edgeCount} edge${edgeCount > 1 ? 's' : ''}`}
                        {cascadingEdges.length > 0 && `, ${cascadingEdges.length} connected edge${cascadingEdges.length > 1 ? 's' : ''}`}
                    </p>

                    {/* Selected items */}
                    {items.length > 0 && (
                        <ul className="flex flex-col gap-1 mb-2">
                            {items.map((item) => (
                                <li key={item.id} className="flex items-center gap-2 text-xs">
                                    <span className="bg-ink/40 rounded px-1 text-micro text-muted shrink-0">
                                        {item.type}
                                    </span>
                                    <span className="text-parchment/80 truncate">{item.label}</span>
                                    <span className="text-muted text-micro shrink-0">({item.kind})</span>
                                </li>
                            ))}
                        </ul>
                    )}

                    {/* Cascading edges */}
                    {cascadingEdges.length > 0 && (
                        <div className="pt-2 border-t border-rule/50">
                            <span className="text-micro text-muted uppercase tracking-wide">
                                Also removes {cascadingEdges.length} connected edge{cascadingEdges.length > 1 ? 's' : ''}:
                            </span>
                            <ul className="mt-1 flex flex-col gap-0.5">
                                {cascadingEdges.map((e) => (
                                    <li key={e.id} className="text-micro text-muted flex items-center gap-1">
                                        <span className="truncate">{e.fromLabel}</span>
                                        <span>→</span>
                                        <span className="truncate">{e.toLabel}</span>
                                        <span className="text-muted/60">({e.kind})</span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div className="flex justify-end gap-2 px-4 py-2 border-t border-rule">
                    <button
                        onClick={onCancel}
                        className="text-xs px-3 py-1 rounded border border-rule text-parchment hover:bg-ink/30 transition-colors"
                    >
                        Cancel
                    </button>
                    <button
                        onClick={onConfirm}
                        className="text-xs px-3 py-1 rounded bg-red-600 text-white hover:bg-red-700 transition-colors"
                    >
                        Delete
                    </button>
                </div>
            </div>
        </div>
    );
}
