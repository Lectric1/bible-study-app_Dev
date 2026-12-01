import { X } from 'lucide-react';
import { clauseToString } from '../utils/filterParser.js';

/**
 * FilterChips — removable filter chips shown below the search bar.
 *
 * Props:
 *   activeFilters  {Array<{field, op, value}>}  — current filter clauses
 *   removeFilter   {fn(index: number)}          — remove clause at index
 *   clearFilters   {fn()}                       — remove all clauses
 *
 * Behavior:
 *   - Renders nothing if activeFilters is empty.
 *   - Each chip shows the clause as a short string (e.g., 'kind == "person"').
 *   - Clicking × removes that specific clause.
 *   - "Clear all" link removes all clauses.
 */
export default function FilterChips({
    activeFilters,
    removeFilter,
    clearFilters,
}) {
    if (!activeFilters || activeFilters.length === 0) return null;

    return (
        <div className="border-b border-rule px-3 py-2">
            <div className="flex flex-wrap gap-1">
                {activeFilters.map((clause, i) => (
                    <span
                        key={`${clause.field}-${i}`}
                        className="inline-flex items-center gap-0.5 bg-ink/30 border border-rule rounded px-1.5 py-0.5 text-micro text-parchment"
                        data-testid={`filter-chip-${i}`}
                    >
                        {clauseToString(clause)}
                        <button
                            onClick={() => removeFilter(i)}
                            className="ml-0.5 text-muted hover:text-parchment transition-colors"
                            title="Remove filter"
                        >
                            <X size={10} />
                        </button>
                    </span>
                ))}
            </div>
            <button
                onClick={clearFilters}
                className="text-micro text-muted hover:text-parchment mt-1 transition-colors"
            >
                Clear all
            </button>
        </div>
    );
}
