// frontend/src/components/SynchronismTable.jsx
import { useState, useRef, useCallback, useMemo, useEffect } from 'react';
import { extractSynchronisms, filterByKind, SYNC_COLUMNS } from '../utils/synchronismUtils.js';

const ROW_HEIGHT = 32;
const BUFFER = 5;

export default function SynchronismTable({
    doc,
    dimmedIds,
    searchOpen,
    onSelectEdge,
}) {
    // ─── Local (session) state ─────────────────────────────────────────────
    const [sort, setSort] = useState(null); // { key, dir: 'asc'|'desc' } | null
    const [kingsOnly, setKingsOnly] = useState(false);
    const [scrollTop, setScrollTop] = useState(0);
    const [containerHeight, setContainerHeight] = useState(600);

    const scrollRef = useRef(null);

    // ─── Derived ───────────────────────────────────────────────────────────
    const allRows = useMemo(() => extractSynchronisms(doc), [doc]);

    const kindFiltered = useMemo(() => {
        if (!kingsOnly) return allRows;
        return filterByKind(allRows);
    }, [allRows, kingsOnly]);

    const visibleRows = useMemo(() => {
        if (!searchOpen || !dimmedIds || dimmedIds.size === 0) return kindFiltered;
        // Dim (hide) rows where either endpoint is dimmed
        return kindFiltered.filter(
            (r) => !dimmedIds.has(r.from.id) && !dimmedIds.has(r.to.id)
        );
    }, [kindFiltered, searchOpen, dimmedIds]);

    const sortedRows = useMemo(() => {
        if (!sort) return visibleRows;
        const col = SYNC_COLUMNS.find((c) => c.key === sort.key);
        if (!col) return visibleRows;
        const dir = sort.dir === 'asc' ? 1 : -1;
        return [...visibleRows].sort((a, b) => {
            const va = col.accessor(a);
            const vb = col.accessor(b);
            if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * dir;
            return String(va).localeCompare(String(vb)) * dir;
        });
    }, [visibleRows, sort]);

    // ─── Virtualization ────────────────────────────────────────────────────
    const totalRows = sortedRows.length;
    const startIdx = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - BUFFER);
    const endIdx = Math.min(totalRows, Math.ceil((scrollTop + containerHeight) / ROW_HEIGHT) + BUFFER);
    const visibleSlice = sortedRows.slice(startIdx, endIdx);
    const padTop = startIdx * ROW_HEIGHT;
    const padBottom = (totalRows - endIdx) * ROW_HEIGHT;

    // ─── Track container height ────────────────────────────────────────────
    useEffect(() => {
        const el = scrollRef.current;
        if (!el) return;
        const ro = new ResizeObserver((entries) => {
            for (const entry of entries) {
                setContainerHeight(entry.contentRect.height);
            }
        });
        ro.observe(el);
        return () => ro.disconnect();
    }, []);

    // ─── Sort ──────────────────────────────────────────────────────────────
    const handleSortClick = useCallback((colKey) => {
        setSort((prev) => {
            if (!prev || prev.key !== colKey) return { key: colKey, dir: 'asc' };
            if (prev.dir === 'asc') return { key: colKey, dir: 'desc' };
            return null;
        });
    }, []);

    // ─── Row click → select edge ───────────────────────────────────────────
    const handleRowClick = useCallback((row) => {
        if (onSelectEdge) onSelectEdge(row.edgeId);
    }, [onSelectEdge]);

    // ─── Scroll ────────────────────────────────────────────────────────────
    const handleScroll = useCallback((e) => {
        setScrollTop(e.target.scrollTop);
    }, []);

    // ─── Empty state ───────────────────────────────────────────────────────
    if (allRows.length === 0) {
        return (
            <div className="flex h-full items-center justify-center">
                <div className="text-center">
                    <p className="text-sm text-muted">No synchronisms found.</p>
                    <p className="text-xs text-muted/60 mt-1">
                        Add <code className="text-brass">synchronizes</code> edges between time-stamped nodes.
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
                <span className="text-xs text-parchment font-medium">
                    Synchronism Table
                </span>
                <span className="text-micro text-muted">
                    {totalRows} pair{totalRows !== 1 ? 's' : ''}
                </span>

                <div className="flex-1" />

                <label className="flex items-center gap-1.5 text-xs text-muted cursor-pointer select-none">
                    <input
                        type="checkbox"
                        className="w-3.5 h-3.5 accent-amber-700"
                        checked={kingsOnly}
                        onChange={(e) => setKingsOnly(e.target.checked)}
                    />
                    Kings only
                </label>
            </div>

            {/* Table */}
            <div ref={scrollRef} className="flex-1 overflow-auto min-h-0" onScroll={handleScroll}>
                <table className="border-collapse w-max" style={{ minWidth: '100%' }}>
                    <thead className="sticky top-0 z-10">
                        <tr>
                            <th className="w-8 min-w-[32px] px-1 py-1 bg-ink border-b border-rule text-right" />
                            {SYNC_COLUMNS.map((col) => (
                                <th
                                    key={col.key}
                                    className="px-2 py-1 bg-ink border-b border-rule text-left select-none cursor-pointer hover:text-parchment"
                                    style={{ width: col.width, minWidth: col.width }}
                                    onClick={() => handleSortClick(col.key)}
                                >
                                    <span className={`text-xs font-medium ${sort?.key === col.key ? 'text-brass' : 'text-muted'}`}>
                                        {col.label}
                                    </span>
                                    {sort?.key === col.key && (
                                        <span className="text-brass text-xs ml-0.5">{sort.dir === 'asc' ? '↑' : '↓'}</span>
                                    )}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {padTop > 0 && (
                            <tr style={{ height: padTop }}><td colSpan={SYNC_COLUMNS.length + 1} /></tr>
                        )}

                        {visibleSlice.map((row, i) => {
                            const idx = startIdx + i;
                            return (
                                <tr
                                    key={row.edgeId}
                                    className="cursor-pointer hover:bg-ink/20 transition-colors"
                                    style={{ height: ROW_HEIGHT }}
                                    onClick={() => handleRowClick(row)}
                                >
                                    <td className="px-1 text-right text-micro text-muted border-b border-rule/30">
                                        {idx + 1}
                                    </td>
                                    {SYNC_COLUMNS.map((col) => {
                                        const val = col.accessor(row);
                                        const isNumeric = typeof val === 'number';
                                        return (
                                            <td
                                                key={col.key}
                                                className="px-2 py-0.5 text-xs text-parchment border-b border-rule/30 truncate"
                                                style={{ width: col.width, minWidth: col.width }}
                                            >
                                                {val == null || val === '' ? (
                                                    <span className="text-muted/30">—</span>
                                                ) : (
                                                    <span className={col.key === 'overlap' && val > 0 ? 'text-brass' : col.key === 'gap' && val > 0 ? 'text-red-400' : ''}>
                                                        {isNumeric && val < 0 ? `${val}` : val}
                                                    </span>
                                                )}
                                            </td>
                                        );
                                    })}
                                </tr>
                            );
                        })}

                        {padBottom > 0 && (
                            <tr style={{ height: padBottom }}><td colSpan={SYNC_COLUMNS.length + 1} /></tr>
                        )}
                    </tbody>
                </table>
            </div>

            {/* Status bar */}
            <div className="flex items-center gap-3 px-3 py-1 border-t border-rule text-micro text-muted shrink-0">
                <span>{visibleSlice.length} of {totalRows} rows</span>
                {sort && <span>Sort: {sort.key} {sort.dir}</span>}
                {kingsOnly && <span className="text-brass">Kings only</span>}
            </div>
        </div>
    );
}
