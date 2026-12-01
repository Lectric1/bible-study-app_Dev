// frontend/src/components/SpreadsheetView.jsx
import { useState, useRef, useCallback, useMemo, useEffect } from 'react';
import { Download, Upload, GripVertical } from 'lucide-react';
import { NODE_COLUMNS, EDGE_COLUMNS, sortItems } from '../utils/spreadsheetColumns.js';
import { nodesToCsv, edgesToCsv, parseCsv, csvRowsToNodes, csvRowsToEdges, downloadCsv } from '../utils/csvUtils.js';

const ROW_HEIGHT = 32;
const BUFFER = 5;

// ─── Inline Edit Cell ────────────────────────────────────────────────────────

function EditCell({ col, value, onCommit, onCancel }) {
  const inputRef = useRef(null);

  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.focus();
      if (inputRef.current.select) inputRef.current.select();
    }
  }, []);

  const handleKey = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      onCommit(inputRef.current.value);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onCancel();
    }
  };

  if (col.type === 'enum') {
    return (
      <select
        ref={inputRef}
        className="w-full h-full text-xs bg-ink text-parchment border border-brass rounded px-1 focus:outline-none"
        value={value}
        onChange={(e) => onCommit(e.target.value)}
        onBlur={onCancel}
        onKeyDown={handleKey}
      >
        <option value="">—</option>
        {col.enum.map((v) => <option key={v} value={v}>{v}</option>)}
      </select>
    );
  }

  if (col.type === 'boolean') {
    return (
      <input
        ref={inputRef}
        type="checkbox"
        className="w-4 h-4 accent-amber-700"
        checked={value === '🔒' || value === true}
        onChange={(e) => onCommit(e.target.checked)}
        onBlur={onCancel}
        onKeyDown={handleKey}
      />
    );
  }

  return (
    <input
      ref={inputRef}
      type={col.type === 'number' ? 'number' : 'text'}
      className="w-full h-full text-xs bg-ink text-parchment border border-brass rounded px-1 focus:outline-none"
      defaultValue={value}
      onKeyDown={handleKey}
      onBlur={onCancel}
    />
  );
}

// ─── Main Component ──────────────────────────────────────────────────────────

export default function SpreadsheetView({
  doc,
  dispatch,
  selection,
  select,
  toggleSelectNode,
  toggleSelectEdge,
  dimmedIds,
  searchOpen,
}) {
  // ─── Local (session) state ─────────────────────────────────────────────
  const [tab, setTab] = useState('nodes');
  const [sort, setSort] = useState(null); // { key, dir: 'asc'|'desc' } | null
  const [colOrder, setColOrder] = useState(null); // array of keys or null
  const [colWidths, setColWidths] = useState({});
  const [editing, setEditing] = useState(null); // { rowId, colKey }
  const [scrollTop, setScrollTop] = useState(0);
  const [containerHeight, setContainerHeight] = useState(600);
  const [dragColKey, setDragColKey] = useState(null);
  const [dragOverColKey, setDragOverColKey] = useState(null);

  const scrollRef = useRef(null);
  const resizeRef = useRef(null); // { colKey, startX, startWidth }
  const anchorRef = useRef(null); // for shift+click range select
  const fileInputRef = useRef(null);

  // ─── Derived ───────────────────────────────────────────────────────────
  const baseColumns = tab === 'nodes' ? NODE_COLUMNS : EDGE_COLUMNS;
  const orderedCols = useMemo(() => {
    if (!colOrder) return baseColumns;
    const map = new Map(baseColumns.map((c) => [c.key, c]));
    const result = colOrder.map((k) => map.get(k)).filter(Boolean);
    // Append any columns not in colOrder (e.g. newly added)
    for (const c of baseColumns) {
      if (!colOrder.includes(c.key)) result.push(c);
    }
    return result;
  }, [baseColumns, colOrder]);

  const allItems = tab === 'nodes' ? doc.nodes : doc.edges;

  const visibleItems = useMemo(() => {
    if (!searchOpen || !dimmedIds || dimmedIds.size === 0) return allItems;
    return allItems.filter((item) => !dimmedIds.has(item.id));
  }, [allItems, searchOpen, dimmedIds]);

  const sortedItems = useMemo(() => {
    if (!sort) return visibleItems;
    const col = baseColumns.find((c) => c.key === sort.key);
    if (!col) return visibleItems;
    return sortItems(visibleItems, col, sort.dir);
  }, [visibleItems, sort, baseColumns]);

  // ─── Virtualization ────────────────────────────────────────────────────
  const totalRows = sortedItems.length;
  const startIdx = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - BUFFER);
  const endIdx = Math.min(totalRows, Math.ceil((scrollTop + containerHeight) / ROW_HEIGHT) + BUFFER);
  const visibleSlice = sortedItems.slice(startIdx, endIdx);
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

  // ─── Selection helpers ─────────────────────────────────────────────────
  const selectedIds = tab === 'nodes' ? new Set(selection.nodeIds) : new Set(selection.edgeIds);

  const isItemSelected = useCallback((item) => selectedIds.has(item.id), [selectedIds]);

  // ─── Row click ─────────────────────────────────────────────────────────
  const handleRowClick = useCallback((e, item) => {
    if (e.shiftKey && anchorRef.current) {
      // Range select
      const items = sortedItems;
      const anchorIdx = items.findIndex((i) => i.id === anchorRef.current);
      const clickIdx = items.findIndex((i) => i.id === item.id);
      if (anchorIdx !== -1 && clickIdx !== -1) {
        const [lo, hi] = anchorIdx < clickIdx ? [anchorIdx, clickIdx] : [clickIdx, anchorIdx];
        const rangeIds = items.slice(lo, hi + 1).map((i) => i.id);
        if (tab === 'nodes') select(rangeIds, []);
        else select([], rangeIds);
        return;
      }
    }

    if (e.ctrlKey || e.metaKey) {
      if (tab === 'nodes') toggleSelectNode(item.id);
      else toggleSelectEdge(item.id);
      anchorRef.current = item.id;
      return;
    }

    // Plain click: select single
    anchorRef.current = item.id;
    if (tab === 'nodes') select([item.id], []);
    else select([], [item.id]);
  }, [sortedItems, tab, select, toggleSelectNode, toggleSelectEdge]);

  // ─── Cell double-click → edit ──────────────────────────────────────────
  const handleCellDoubleClick = useCallback((e, item, col) => {
    if (!col.editable) return;
    if (item.locked) return;
    e.preventDefault();
    setEditing({ rowId: item.id, colKey: col.key });
  }, []);

  // ─── Commit edit ───────────────────────────────────────────────────────
  const commitEdit = useCallback((rawValue) => {
    if (!editing) return;
    const { rowId, colKey } = editing;
    const col = baseColumns.find((c) => c.key === colKey);
    if (!col || !col.setter) { setEditing(null); return; }

    const { path, value } = col.setter(null, rawValue);

    // If multi-select (>1 of this type), use batch.update
    const selCount = tab === 'nodes' ? selection.nodeIds.length : selection.edgeIds.length;
    const isMulti = selCount > 1 && selectedIds.has(rowId);

    if (isMulti) {
      const ids = tab === 'nodes' ? selection.nodeIds : selection.edgeIds;
      dispatch({ type: 'batch.update', nodeIds: tab === 'nodes' ? ids : [], edgeIds: tab === 'edges' ? ids : [], path, value });
    } else {
      if (tab === 'nodes') {
        dispatch({ type: 'node.update', id: rowId, fields: path, value });
      } else {
        dispatch({ type: 'edge.update', id: rowId, fields: path, value });
      }
    }
    setEditing(null);
  }, [editing, baseColumns, tab, selection, selectedIds, dispatch]);

  const cancelEdit = useCallback(() => setEditing(null), []);

  // ─── Sort ──────────────────────────────────────────────────────────────
  const handleSortClick = useCallback((colKey) => {
    setSort((prev) => {
      if (!prev || prev.key !== colKey) return { key: colKey, dir: 'asc' };
      if (prev.dir === 'asc') return { key: colKey, dir: 'desc' };
      return null;
    });
  }, []);

  // ─── Column resize ─────────────────────────────────────────────────────
  const handleResizeStart = useCallback((e, colKey) => {
    e.preventDefault();
    e.stopPropagation();
    const col = baseColumns.find((c) => c.key === colKey);
    resizeRef.current = {
      colKey,
      startX: e.clientX,
      startWidth: colWidths[colKey] || col.width,
    };

    const onMove = (ev) => {
      if (!resizeRef.current) return;
      const delta = ev.clientX - resizeRef.current.startX;
      const minW = baseColumns.find((c) => c.key === resizeRef.current.colKey)?.minWidth || 50;
      const newW = Math.max(minW, resizeRef.current.startWidth + delta);
      setColWidths((prev) => ({ ...prev, [resizeRef.current.colKey]: newW }));
    };
    const onUp = () => {
      resizeRef.current = null;
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerup', onUp);
    };
    document.addEventListener('pointermove', onMove);
    document.addEventListener('pointerup', onUp);
  }, [baseColumns, colWidths]);

  // ─── Column reorder (HTML5 DnD) ────────────────────────────────────────
  const handleDragStart = useCallback((e, colKey) => {
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', colKey);
    setDragColKey(colKey);
  }, []);

  const handleDragOver = useCallback((e, colKey) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    setDragOverColKey(colKey);
  }, []);

  const handleDrop = useCallback((e, targetKey) => {
    e.preventDefault();
    const sourceKey = dragColKey;
    if (!sourceKey || sourceKey === targetKey) {
      setDragColKey(null);
      setDragOverColKey(null);
      return;
    }
    const current = colOrder || baseColumns.map((c) => c.key);
    const fromIdx = current.indexOf(sourceKey);
    const toIdx = current.indexOf(targetKey);
    if (fromIdx === -1 || toIdx === -1) return;
    current.splice(fromIdx, 1);
    current.splice(toIdx, 0, sourceKey);
    setColOrder(current);
    setDragColKey(null);
    setDragOverColKey(null);
  }, [dragColKey, colOrder, baseColumns]);

  const handleDragEnd = useCallback(() => {
    setDragColKey(null);
    setDragOverColKey(null);
  }, []);

  // ─── CSV Export ────────────────────────────────────────────────────────
  const handleExportCsv = useCallback(() => {
    const filename = `${doc.meta?.title || 'timeline'}_${tab}.csv`;
    if (tab === 'nodes') {
      downloadCsv(filename, nodesToCsv(sortedItems));
    } else {
      downloadCsv(filename, edgesToCsv(sortedItems));
    }
  }, [tab, sortedItems, doc.meta?.title]);

  // ─── CSV Import ────────────────────────────────────────────────────────
  const handleImportCsv = useCallback((e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = ev.target.result;
      const { headers, rows } = parseCsv(text);
      if (!rows.length) return;

      if (tab === 'nodes') {
        const newNodes = csvRowsToNodes(rows);
        // Overwrite existing by ID, add new
        const existingMap = new Map(doc.nodes.map((n) => [n.id, n]));
        const toAdd = [];
        const toUpdate = [];
        for (const node of newNodes) {
          if (existingMap.has(node.id)) {
            toUpdate.push({ id: node.id, node });
          } else {
            toAdd.push(node);
          }
        }
        // Dispatch updates then adds
        for (const { id, node } of toUpdate) {
          for (const [key, value] of Object.entries(node)) {
            if (key === 'id') continue;
            if (value == null || value === '' || (Array.isArray(value) && value.length === 0)) continue;
            dispatch({ type: 'node.update', id, fields: key, value });
          }
        }
        for (const node of toAdd) {
          dispatch({ type: 'node.create', node });
        }
      } else {
        const newEdges = csvRowsToEdges(rows);
        const existingMap = new Map(doc.edges.map((ed) => [ed.id, ed]));
        const toAdd = [];
        const toUpdate = [];
        for (const edge of newEdges) {
          if (existingMap.has(edge.id)) {
            toUpdate.push({ id: edge.id, edge });
          } else {
            toAdd.push(edge);
          }
        }
        for (const { id, edge } of toUpdate) {
          for (const [key, value] of Object.entries(edge)) {
            if (['id', 'from', 'to', 'kind'].includes(key)) continue;
            if (value == null || value === '') continue;
            dispatch({ type: 'edge.update', id, fields: key, value });
          }
        }
        for (const edge of toAdd) {
          dispatch({ type: 'edge.create', edge });
        }
      }
    };
    reader.readAsText(file);
    e.target.value = ''; // allow re-selecting same file
  }, [tab, doc.nodes, doc.edges, dispatch]);

  // ─── Scroll handler ────────────────────────────────────────────────────
  const handleScroll = useCallback((e) => {
    setScrollTop(e.target.scrollTop);
  }, []);

  // ─── Get cell value for display ────────────────────────────────────────
  const getCellValue = useCallback((item, col) => {
    return col.accessor(item);
  }, []);

  // ─── Get cell width ────────────────────────────────────────────────────
  const getColWidth = useCallback((col) => {
    return colWidths[col.key] || col.width;
  }, [colWidths]);

  // ─── Render ────────────────────────────────────────────────────────────
  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Toolbar */}
      <div className="flex items-center gap-2 px-3 py-1.5 border-b border-rule shrink-0">
        {/* Tabs */}
        <div className="flex rounded overflow-hidden border border-rule">
          <button
            className={`px-2.5 py-0.5 text-xs transition-colors ${
              tab === 'nodes' ? 'bg-brass/10 text-brass' : 'text-muted hover:text-parchment'
            }`}
            onClick={() => { setTab('nodes'); setSort(null); setColOrder(null); }}
          >
            Nodes ({doc.nodes.length})
          </button>
          <button
            className={`px-2.5 py-0.5 text-xs transition-colors border-l border-rule ${
              tab === 'edges' ? 'bg-brass/10 text-brass' : 'text-muted hover:text-parchment'
            }`}
            onClick={() => { setTab('edges'); setSort(null); setColOrder(null); }}
          >
            Edges ({doc.edges.length})
          </button>
        </div>

        <div className="flex-1" />

        {/* CSV buttons */}
        <button
          className="flex items-center gap-1 text-xs text-muted hover:text-parchment transition-colors px-2 py-1 rounded hover:bg-ink/30"
          onClick={handleExportCsv}
          title="Export visible rows as CSV"
        >
          <Download size={12} /> CSV
        </button>
        <button
          className="flex items-center gap-1 text-xs text-muted hover:text-parchment transition-colors px-2 py-1 rounded hover:bg-ink/30"
          onClick={() => fileInputRef.current?.click()}
          title="Import CSV (overwrites by ID)"
        >
          <Upload size={12} /> CSV
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv"
          className="hidden"
          onChange={handleImportCsv}
        />
      </div>

      {/* Table */}
      <div ref={scrollRef} className="flex-1 overflow-auto min-h-0" onScroll={handleScroll}>
        <table className="border-collapse w-max" style={{ minWidth: '100%' }}>
          <thead className="sticky top-0 z-10">
            <tr>
              {/* Row number gutter */}
              <th className="w-8 min-w-[32px] px-1 py-1 bg-ink border-b border-rule text-right" />
              {orderedCols.map((col) => (
                <th
                  key={col.key}
                  className="relative px-2 py-1 bg-ink border-b border-rule text-left select-none"
                  style={{ width: getColWidth(col), minWidth: col.minWidth }}
                  onClick={() => handleSortClick(col.key)}
                  onDragOver={(e) => handleDragOver(e, col.key)}
                  onDrop={(e) => handleDrop(e, col.key)}
                  draggable
                  onDragStart={(e) => handleDragStart(e, col.key)}
                  onDragEnd={handleDragEnd}
                >
                  <div className="flex items-center gap-1">
                    <GripVertical size={10} className="text-muted/40 cursor-grab shrink-0" />
                    <span className={`text-xs font-medium truncate ${sort?.key === col.key ? 'text-brass' : 'text-parchment'}`}>
                      {col.label}
                    </span>
                    {sort?.key === col.key && (
                      <span className="text-brass text-xs">{sort.dir === 'asc' ? '↑' : '↓'}</span>
                    )}
                  </div>
                  {/* Resize handle */}
                  <div
                    className="absolute top-0 right-0 w-1 h-full cursor-col-resize hover:bg-brass/40"
                    onPointerDown={(e) => handleResizeStart(e, col.key)}
                  />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {/* Top padding */}
            {padTop > 0 && (
              <tr style={{ height: padTop }}><td colSpan={orderedCols.length + 1} /></tr>
            )}

            {visibleSlice.map((item, i) => {
              const idx = startIdx + i;
              const isSelected = isItemSelected(item);
              const isEditingRow = editing?.rowId === item.id;

              return (
                <tr
                  key={item.id}
                  className={`cursor-pointer transition-colors ${
                    isSelected ? 'bg-brass/10' : 'hover:bg-ink/20'
                  }`}
                  style={{ height: ROW_HEIGHT }}
                  onClick={(e) => handleRowClick(e, item)}
                  onDoubleClick={(e) => {
                    // Find which column was double-clicked
                    const cell = e.target.closest('td[data-col-key]');
                    if (!cell) return;
                    const colKey = cell.dataset.colKey;
                    const col = baseColumns.find((c) => c.key === colKey);
                    if (col) handleCellDoubleClick(e, item, col);
                  }}
                >
                  {/* Row number */}
                  <td className="px-1 text-right text-micro text-muted border-b border-rule/30">
                    {idx + 1}
                  </td>
                  {orderedCols.map((col) => {
                    const isEditingCell = isEditingRow && editing?.colKey === col.key;
                    const rawValue = getCellValue(item, col);

                    return (
                      <td
                        key={col.key}
                        data-col-key={col.key}
                        className="px-2 py-0.5 text-xs text-parchment border-b border-rule/30 truncate"
                        style={{ width: getColWidth(col), minWidth: col.minWidth, maxWidth: getColWidth(col) }}
                        title={typeof rawValue === 'string' ? rawValue : undefined}
                      >
                        {isEditingCell ? (
                          <EditCell
                            col={col}
                            value={rawValue}
                            onCommit={commitEdit}
                            onCancel={cancelEdit}
                          />
                        ) : (
                          <span className={col.key === 'locked' ? 'text-brass' : ''}>
                            {rawValue || <span className="text-muted/30">—</span>}
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}

            {/* Bottom padding */}
            {padBottom > 0 && (
              <tr style={{ height: padBottom }}><td colSpan={orderedCols.length + 1} /></tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Status bar */}
      <div className="flex items-center gap-3 px-3 py-1 border-t border-rule text-micro text-muted shrink-0">
        <span>{visibleSlice.length} of {totalRows} rows</span>
        {selectedIds.size > 0 && <span className="text-brass">{selectedIds.size} selected</span>}
        {sort && <span>Sort: {sort.key} {sort.dir}</span>}
      </div>
    </div>
  );
}
