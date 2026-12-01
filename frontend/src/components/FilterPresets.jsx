import { useState, useRef, useEffect } from 'react';
import { ChevronDown, Bookmark } from 'lucide-react';
import presets from '../data/filterPresets.json';

/**
 * FilterPresets — dropdown of saved filter presets.
 *
 * Props:
 *   applyPreset   {fn(clauses: Array)}  — applies a preset's clauses to the store
 *   activeFilters {Array}               — current filters (to highlight active preset)
 *
 * Behavior:
 *   - Closed: small button with Bookmark icon + "Presets" label.
 *   - Open: dropdown list of preset names. Click applies and closes.
 *   - Active preset is highlighted (if current filters match a preset exactly).
 *   - Click outside closes the dropdown.
 */
export default function FilterPresets({ applyPreset, activeFilters }) {
    const [open, setOpen] = useState(false);
    const ref = useRef(null);

    // Close on outside click
    useEffect(() => {
        if (!open) return;
        const handler = (e) => {
            if (ref.current && !ref.current.contains(e.target)) {
                setOpen(false);
            }
        };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, [open]);

    // Check if current filters match a preset (for highlighting)
    const activePresetName = presets.find((p) => {
        if (p.clauses.length !== activeFilters.length) return false;
        return p.clauses.every((c, i) =>
            c.field === activeFilters[i].field &&
            c.op === activeFilters[i].op &&
            JSON.stringify(c.value) === JSON.stringify(activeFilters[i].value)
        );
    })?.name;

    return (
        <div className="relative border-b border-rule px-3 py-2" ref={ref}>
            <button
                onClick={() => setOpen((o) => !o)}
                className="flex items-center gap-1.5 text-xs text-muted hover:text-parchment transition-colors w-full"
            >
                <Bookmark size={12} />
                <span>{activePresetName || 'Presets'}</span>
                <ChevronDown size={12} className={`ml-auto transition-transform ${open ? 'rotate-180' : ''}`} />
            </button>

            {open && (
                <div className="absolute left-3 right-3 top-full mt-1 bg-panel border border-rule rounded shadow-lg z-50 max-h-48 overflow-y-auto">
                    {presets.map((p) => (
                        <button
                            key={p.name}
                            onClick={() => {
                                applyPreset(p.clauses);
                                setOpen(false);
                            }}
                            className={`block w-full text-left px-2 py-1.5 text-xs transition-colors ${
                                p.name === activePresetName
                                    ? 'bg-brass/10 text-brass'
                                    : 'text-parchment hover:bg-ink/30'
                            }`}
                        >
                            {p.name}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}
