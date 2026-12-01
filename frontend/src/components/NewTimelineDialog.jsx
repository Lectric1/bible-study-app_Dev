import { useState } from 'react';
import { X } from 'lucide-react';

const CHRONOLOGIES = ['thiele', 'early', 'late', 'ussher', 'standard'];

export default function NewTimelineDialog({ onCreate, onCancel }) {
  const [title, setTitle] = useState('');
  const [startYear, setStartYear] = useState(-2000);
  const [endYear, setEndYear] = useState(100);
  const [chronology, setChronology] = useState('thiele');

  const canSubmit = title.trim().length > 0;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!canSubmit) return;
    onCreate({
      title: title.trim(),
      yearRange: [startYear, endYear],
      defaultChronology: chronology,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/60" onClick={onCancel}>
      <div
        className="bg-panel border border-rule rounded-lg p-4 w-80 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-display text-parchment">New Timeline</h3>
          <button onClick={onCancel} className="text-muted hover:text-parchment">
            <X size={14} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <div>
            <label className="text-xs text-muted block mb-1">Title *</label>
            <input
              autoFocus
              className="w-full bg-ink border border-rule rounded px-2 py-1.5 text-xs text-parchment focus:border-brass focus:outline-none"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Old Testament Chronology"
            />
          </div>

          <div className="flex gap-2">
            <div className="flex-1">
              <label className="text-xs text-muted block mb-1">Start year</label>
              <input
                type="number"
                className="w-full bg-ink border border-rule rounded px-2 py-1.5 text-xs text-parchment focus:border-brass focus:outline-none"
                value={startYear}
                onChange={(e) => setStartYear(parseInt(e.target.value, 10) || 0)}
              />
            </div>
            <div className="flex-1">
              <label className="text-xs text-muted block mb-1">End year</label>
              <input
                type="number"
                className="w-full bg-ink border border-rule rounded px-2 py-1.5 text-xs text-parchment focus:border-brass focus:outline-none"
                value={endYear}
                onChange={(e) => setEndYear(parseInt(e.target.value, 10) || 0)}
              />
            </div>
          </div>

          <div>
            <label className="text-xs text-muted block mb-1">Default chronology</label>
            <select
              className="w-full bg-ink border border-rule rounded px-2 py-1.5 text-xs text-parchment focus:border-brass focus:outline-none"
              value={chronology}
              onChange={(e) => setChronology(e.target.value)}
            >
              {CHRONOLOGIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs text-muted block mb-1">Template</label>
            <select
              disabled
              className="w-full bg-ink border border-rule rounded px-2 py-1.5 text-xs text-muted cursor-not-allowed"
            >
              <option>Blank</option>
            </select>
          </div>

          <div className="flex justify-end gap-2 mt-2">
            <button
              type="button"
              onClick={onCancel}
              className="text-xs text-muted hover:text-parchment px-3 py-1.5 rounded"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!canSubmit}
              className={`text-xs px-3 py-1.5 rounded ${
                canSubmit
                  ? 'bg-brass/20 text-brass hover:bg-brass/30'
                  : 'text-muted/40 cursor-default'
              }`}
            >
              Create
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
