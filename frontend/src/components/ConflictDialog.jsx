// frontend/src/components/ConflictDialog.jsx
import { useState } from 'react';
import { X, AlertTriangle, Check } from 'lucide-react';

export default function ConflictDialog({ conflicts, onResolve, onCancel }) {
  const [resolutions, setResolutions] = useState(() =>
    conflicts.map((c) => ({
      ...c,
      fields: c.fields.map((f) => ({ ...f })),
      choice: c.hardConflict ? undefined : undefined,
    }))
  );

  const allHardResolved = resolutions
    .filter((r) => r.hardConflict)
    .every((r) => r.choice !== undefined);

  function toggleField(index, fieldIndex) {
    setResolutions((prev) =>
      prev.map((r, i) =>
        i === index
          ? { ...r, fields: r.fields.map((f, fi) => (fi === fieldIndex ? { ...f, useIncoming: !f.useIncoming } : f)) }
          : r
      )
    );
  }

  function setHardChoice(index, choice) {
    setResolutions((prev) => prev.map((r, i) => (i === index ? { ...r, choice } : r)));
  }

  function handleResolve() {
    onResolve(resolutions);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/60">
      <div className="bg-panel border border-rule rounded max-w-3xl w-full mx-4 max-h-[80vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-rule shrink-0">
          <h2 className="font-display text-parchment">Resolve Import Conflicts</h2>
          <button onClick={onCancel} className="text-muted hover:text-parchment">
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {resolutions.map((res, idx) => (
            <div key={res.type + res.id} className="border border-rule rounded p-3">
              {/* Title */}
              <div className="flex items-center gap-2 mb-2">
                <span className="text-label text-parchment">
                  {res.type === 'meta' ? 'Timeline Meta' : `${res.type.charAt(0).toUpperCase() + res.type.slice(1)} "${res.id}"`}
                </span>
                {res.hardConflict && (
                  <span className="flex items-center gap-1 text-brass text-micro">
                    <AlertTriangle size={12} /> kind mismatch
                  </span>
                )}
              </div>

              {/* Hard conflict: pick one */}
              {res.hardConflict ? (
                <div className="flex gap-4">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name={`hard-${idx}`}
                      checked={res.choice === 'current'}
                      onChange={() => setHardChoice(idx, 'current')}
                      className="accent-amber-700"
                    />
                    <span className="text-parchment text-sm">Keep current</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name={`hard-${idx}`}
                      checked={res.choice === 'incoming'}
                      onChange={() => setHardChoice(idx, 'incoming')}
                      className="accent-amber-700"
                    />
                    <span className="text-parchment text-sm">Use incoming</span>
                  </label>
                </div>
              ) : (
                /* Per-field checkboxes */
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-muted text-micro">
                      <th className="text-left py-1 w-10"></th>
                      <th className="text-left py-1">Field</th>
                      <th className="text-left py-1">Current</th>
                      <th className="text-left py-1">Incoming</th>
                    </tr>
                  </thead>
                  <tbody>
                    {res.fields.map((f, fi) => (
                      <tr key={f.key} className="border-t border-rule/50">
                        <td className="py-1">
                          <input
                            type="checkbox"
                            checked={f.useIncoming}
                            onChange={() => toggleField(idx, fi)}
                            className="accent-amber-700"
                          />
                        </td>
                        <td className="py-1 text-label text-parchment">{f.key}</td>
                        <td className="py-1 text-muted">{formatValue(f.currentValue)}</td>
                        <td className="py-1 text-parchment">{formatValue(f.incomingValue)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          ))}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 px-4 py-3 border-t border-rule shrink-0">
          <button onClick={onCancel} className="text-muted hover:text-parchment text-sm px-3 py-1.5">
            Cancel
          </button>
          <button
            onClick={handleResolve}
            disabled={!allHardResolved}
            className="flex items-center gap-1.5 bg-brass/10 text-brass border border-brass/30 rounded px-3 py-1.5 text-sm hover:bg-brass/20 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Check size={14} />
            Apply & Import
          </button>
        </div>
      </div>
    </div>
  );
}

function formatValue(v) {
  if (v === null || v === undefined) return '—';
  if (typeof v === 'string') return v.length > 40 ? v.slice(0, 37) + '…' : v;
  if (typeof v === 'number') return String(v);
  if (Array.isArray(v)) return `[${v.join(', ')}]`;
  return JSON.stringify(v);
}
