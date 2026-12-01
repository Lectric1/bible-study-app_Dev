// CSV serialize/parse for the Spreadsheet view.
// Handles quoted fields, embedded commas, embedded newlines, escaped quotes.

import { NODE_COLUMNS, EDGE_COLUMNS } from './spreadsheetColumns.js';

// ─── Serialize ───────────────────────────────────────────────────────────────

function escapeCsvField(value) {
  const s = value == null ? '' : String(value);
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return '"' + s.replace(/"/g, '""') + '"';
  }
  return s;
}

export function nodesToCsv(nodes) {
  const cols = NODE_COLUMNS;
  const header = cols.map((c) => c.key).join(',');
  const rows = nodes.map((n) =>
    cols.map((c) => escapeCsvField(c.accessor(n))).join(',')
  );
  return [header, ...rows].join('\n');
}

export function edgesToCsv(edges) {
  const cols = EDGE_COLUMNS;
  const header = cols.map((c) => c.key).join(',');
  const rows = edges.map((e) =>
    cols.map((c) => escapeCsvField(c.accessor(e))).join(',')
  );
  return [header, ...rows].join('\n');
}

// ─── Parse ───────────────────────────────────────────────────────────────────

function parseCsvLine(line) {
  const fields = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') { current += '"'; i++; }
        else { inQuotes = false; }
      } else { current += ch; }
    } else {
      if (ch === '"') { inQuotes = true; }
      else if (ch === ',') { fields.push(current); current = ''; }
      else { current += ch; }
    }
  }
  fields.push(current);
  return fields;
}

export function parseCsv(text) {
    const lines = text.split('\n').filter((l) => l.trim() !== '');
    if (lines.length === 0) return { headers: [], rows: [] };
    const headers = parseCsvLine(lines[0]);
    const rows = lines.slice(1).map((line) => {
        const fields = parseCsvLine(line);
        const obj = {};
        headers.forEach((h, i) => { obj[h] = fields[i] ?? ''; });
        return obj;
    });
    return { headers, rows };
}

// ─── CSV → node/edge objects (for import) ────────────────────────────────────

function coerceValue(col, raw) {
  switch (col.type) {
    case 'number': return raw === '' ? null : Number(raw);
    case 'boolean': return raw === 'true' || raw === '🔒' || raw === '1';
    case 'array': return raw ? raw.split(',').map((s) => s.trim()).filter(Boolean) : [];
    default: return raw;
  }
}

export function csvRowsToNodes(rows) {
  const cols = NODE_COLUMNS;
  return rows.map((row) => {
    const node = { id: row.id, label: row.label, kind: row.kind };
    for (const col of cols) {
      if (col.key === 'id' || col.key === 'label' || col.key === 'kind') continue;
      if (row[col.key] != null && row[col.key] !== '') {
        const value = coerceValue(col, row[col.key]);
        // Set via dot-path
        const keys = col.key.split('.');
        let cur = node;
        for (let i = 0; i < keys.length - 1; i++) {
          if (cur[keys[i]] == null) cur[keys[i]] = {};
          cur = cur[keys[i]];
        }
        cur[keys[keys.length - 1]] = value;
      }
    }
    return node;
  });
}

export function csvRowsToEdges(rows) {
  const cols = EDGE_COLUMNS;
  return rows.map((row) => {
    const edge = { id: row.id, from: row.from, to: row.to, kind: row.kind };
    for (const col of cols) {
      if (['id', 'from', 'to', 'kind'].includes(col.key)) continue;
      if (row[col.key] != null && row[col.key] !== '') {
        const value = coerceValue(col, row[col.key]);
        const keys = col.key.split('.');
        let cur = edge;
        for (let i = 0; i < keys.length - 1; i++) {
          if (cur[keys[i]] == null) cur[keys[i]] = {};
          cur = cur[keys[i]];
        }
        cur[keys[keys.length - 1]] = value;
      }
    }
    return edge;
  });
}

// ─── Download helper ─────────────────────────────────────────────────────────

export function downloadCsv(filename, csvText) {
  const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
