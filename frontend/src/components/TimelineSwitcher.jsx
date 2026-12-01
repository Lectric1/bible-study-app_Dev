import { useState, useRef, useEffect } from 'react';
import { ChevronDown, Plus, Upload, Trash2 } from 'lucide-react';

export default function TimelineSwitcher({
  timelines,
  activeId,
  onSwitch,
  onNew,
  onImport,
  onDelete,
  recentIds,
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  const active = timelines.find((t) => t.id === activeId);

  // Recent: filter to still-existing, preserve order
  const existingIds = new Set(timelines.map((t) => t.id));
  const recent = (recentIds || [])
    .filter((id) => existingIds.has(id) && id !== activeId)
    .slice(0, 5);

  return (
    <div className="relative shrink-0" ref={ref}>
        <button
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1 text-xs text-parchment hover:bg-ink/30 rounded px-2 py-1 min-w-80 max-w-48"
        title="Switch timeline"
        >
        <span className="truncate">{active?.title || 'No timeline'}</span>
        <ChevronDown size={12} className="shrink-0 text-muted" />
      </button>

      {open && (
        <div className="absolute top-full left-0 mt-1 w-64 bg-panel border border-rule rounded shadow-lg z-20 py-1">
          {timelines.map((t) => (
            <div
              key={t.id}
              className="flex items-center gap-2 px-3 py-1.5 hover:bg-ink/20 cursor-pointer group"
              onClick={() => { onSwitch(t.id); setOpen(false); }}
            >
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  t.id === activeId ? 'bg-brass' : 'border border-muted'
                }`}
              />
              <span className="text-xs text-parchment truncate flex-1">{t.title}</span>
              {t.shared && <span className="text-micro text-muted">shared</span>}
              <button
                className="opacity-0 group-hover:opacity-100 text-muted hover:text-red-400 transition-opacity"
                onClick={(e) => { e.stopPropagation(); onDelete(t.id); setOpen(false); }}
                title="Delete timeline"
              >
                <Trash2 size={12} />
              </button>
            </div>
          ))}

          <div className="border-t border-rule my-1" />

          <button
            className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-muted hover:text-parchment hover:bg-ink/20"
            onClick={() => { onNew(); setOpen(false); }}
          >
            <Plus size={12} /> New timeline
          </button>
          <button
            className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-muted hover:text-parchment hover:bg-ink/20"
            onClick={() => { onImport(); setOpen(false); }}
          >
            <Upload size={12} /> Import .timeline.json
          </button>

          {recent.length > 0 && (
            <>
              <div className="border-t border-rule my-1" />
              <div className="px-3 py-1 text-micro text-muted uppercase tracking-wide">Recent</div>
              {recent.map((id) => {
                const t = timelines.find((x) => x.id === id);
                return t ? (
                  <div
                    key={id}
                    className="flex items-center gap-2 px-3 py-1.5 hover:bg-ink/20 cursor-pointer"
                    onClick={() => { onSwitch(id); setOpen(false); }}
                  >
                    <span className="w-2 h-2 rounded-full border border-muted shrink-0" />
                    <span className="text-xs text-muted truncate">{t.title}</span>
                  </div>
                ) : null;
              })}
            </>
          )}
        </div>
      )}
    </div>
  );
}
