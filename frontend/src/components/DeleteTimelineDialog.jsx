import { X, AlertTriangle } from 'lucide-react';

export default function DeleteTimelineDialog({ timeline, referencingTimelines, onConfirm, onCancel }) {
  const { title, _count } = timeline;
  const nodeCount = _count?.nodes ?? 0;
  const edgeCount = _count?.edges ?? 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/60" onClick={onCancel}>
      <div
        className="bg-panel border border-rule rounded-lg p-4 w-96 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-display text-parchment flex items-center gap-2">
            <AlertTriangle size={14} className="text-red-400" />
            Delete Timeline
          </h3>
          <button onClick={onCancel} className="text-muted hover:text-parchment">
            <X size={14} />
          </button>
        </div>

        <p className="text-xs text-parchment mb-2">
          Delete <strong>{title}</strong>?
        </p>
        <p className="text-xs text-muted mb-3">
          This will permanently remove {nodeCount} node{nodeCount !== 1 && 's'} and {edgeCount} edge{edgeCount !== 1 && 's'}.
        </p>

        {referencingTimelines && referencingTimelines.length > 0 && (
          <div className="mb-3 p-2 bg-ink/30 rounded border border-rule">
            <p className="text-micro text-muted mb-1">Other timelines referencing this one:</p>
            <ul className="text-xs text-parchment list-disc list-inside">
              {referencingTimelines.map((t) => (
                <li key={t.id}>{t.title}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex justify-end gap-2">
          <button
            onClick={onCancel}
            className="text-xs text-muted hover:text-parchment px-3 py-1.5 rounded"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            className="text-xs px-3 py-1.5 rounded bg-red-900/40 text-red-300 hover:bg-red-900/60"
          >
            Delete
          </button>
        </div>
      </div>
    </div>
  );
}
