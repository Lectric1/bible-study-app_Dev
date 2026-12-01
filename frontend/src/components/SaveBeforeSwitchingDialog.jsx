import { X } from 'lucide-react';

export default function SaveBeforeSwitchingDialog({ onSaveAndSwitch, onDiscard, onCancel }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/60" onClick={onCancel}>
      <div
        className="bg-panel border border-rule rounded-lg p-4 w-72 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-display text-parchment">Unsaved Changes</h3>
          <button onClick={onCancel} className="text-muted hover:text-parchment">
            <X size={14} />
          </button>
        </div>

        <p className="text-xs text-muted mb-4">
          You have unsaved changes. Save before switching timelines?
        </p>

        <div className="flex justify-end gap-2">
          <button
            onClick={onCancel}
            className="text-xs text-muted hover:text-parchment px-3 py-1.5 rounded"
          >
            Cancel
          </button>
          <button
            onClick={onDiscard}
            className="text-xs text-muted hover:text-parchment px-3 py-1.5 rounded border border-rule"
          >
            Discard
          </button>
          <button
            onClick={onSaveAndSwitch}
            className="text-xs px-3 py-1.5 rounded bg-brass/20 text-brass hover:bg-brass/30"
          >
            Save &amp; Switch
          </button>
        </div>
      </div>
    </div>
  );
}
