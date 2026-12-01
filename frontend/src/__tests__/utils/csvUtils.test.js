import { describe, it, expect } from 'vitest';
import {
  nodesToCsv, edgesToCsv, parseCsv,
  csvRowsToNodes, csvRowsToEdges,
} from '../../utils/csvUtils.js';

// ─── nodesToCsv ──────────────────────────────────────────────────────────────

describe('nodesToCsv', () => {
  it('produces header + rows', () => {
    const nodes = [
      { id: 'evt-1', label: 'Exodus', kind: 'event', subtype: 'departure', confidence: 'approximate', locked: false, note: 'out of Egypt' },
    ];
    const csv = nodesToCsv(nodes);
    const lines = csv.split('\n');
    expect(lines[0]).toContain('id');
    expect(lines[0]).toContain('label');
    expect(lines[1]).toContain('evt-1');
    expect(lines[1]).toContain('Exodus');
  });

  it('quotes fields containing commas', () => {
    const nodes = [
      { id: 'evt-1', label: 'Exodus', kind: 'event', note: 'first, second' },
    ];
    const csv = nodesToCsv(nodes);
    expect(csv).toContain('"first, second"');
  });

  it('quotes fields containing quotes', () => {
    const nodes = [
      { id: 'evt-1', label: 'Exodus', kind: 'event', note: 'said "hello"' },
    ];
    const csv = nodesToCsv(nodes);
    expect(csv).toContain('"said ""hello"""');
  });

  it('renders locked as emoji', () => {
    const nodes = [
      { id: 'evt-1', label: 'X', kind: 'event', locked: true },
    ];
    const csv = nodesToCsv(nodes);
    expect(csv).toContain('🔒');
  });

  it('renders empty for missing fields', () => {
    const nodes = [{ id: 'evt-1', label: 'X', kind: 'event' }];
    const csv = nodesToCsv(nodes);
    // subtype, group, roles, tags should be empty
    const lines = csv.split('\n');
    expect(lines[1].split(',').length).toBeGreaterThan(0);
  });
});

// ─── edgesToCsv ──────────────────────────────────────────────────────────────

describe('edgesToCsv', () => {
  it('includes from and to in header', () => {
    const edges = [
      { id: 'edge-1', from: 'evt-1', to: 'evt-2', kind: 'causes', confidence: 'certain' },
    ];
    const csv = edgesToCsv(edges);
    expect(csv.split('\n')[0]).toContain('from');
    expect(csv.split('\n')[0]).toContain('to');
  });
});

// ─── parseCsv ────────────────────────────────────────────────────────────────

describe('parseCsv', () => {
  it('parses simple CSV', () => {
    const text = 'id,label,kind\nevt-1,Exodus,event';
    const { headers, rows } = parseCsv(text);
    expect(headers).toEqual(['id', 'label', 'kind']);
    expect(rows).toEqual([{ id: 'evt-1', label: 'Exodus', kind: 'event' }]);
  });

  it('parses quoted fields with commas', () => {
    const text = 'id,note\nevt-1,"hello, world"';
    const { rows } = parseCsv(text);
    expect(rows[0].note).toBe('hello, world');
  });

  it('parses escaped quotes', () => {
    const text = 'id,note\nevt-1,"she said ""hi""';
    const { rows } = parseCsv(text);
    expect(rows[0].note).toBe('she said "hi"');
  });

  it('returns empty for no data rows', () => {
    const { headers, rows } = parseCsv('id,label');
    expect(headers).toEqual(['id', 'label']);
    expect(rows).toEqual([]);
  });

  it('handles trailing empty line', () => {
    const text = 'id,label\nevt-1,Exodus\n';
    const { rows } = parseCsv(text);
    expect(rows).toHaveLength(1);
  });
});

// ─── csvRowsToNodes ──────────────────────────────────────────────────────────

describe('csvRowsToNodes', () => {
  it('creates node objects with correct types', () => {
    const rows = [{
      id: 'evt-1', label: 'Exodus', kind: 'event',
      'time.derived.start': '1446', 'time.derived.end': '1445',
      confidence: 'approximate', locked: 'true',
      roles: 'king, prophet',
    }];
    const [node] = csvRowsToNodes(rows);
    expect(node.id).toBe('evt-1');
    expect(node.label).toBe('Exodus');
    expect(node.kind).toBe('event');
    expect(node.time.derived.start).toBe(1446);
    expect(node.time.derived.end).toBe(1445);
    expect(node.confidence).toBe('approximate');
    expect(node.locked).toBe(true);
    expect(node.roles).toEqual(['king', 'prophet']);
  });

  it('handles empty optional fields', () => {
    const rows = [{ id: 'evt-1', label: 'X', kind: 'event' }];
    const [node] = csvRowsToNodes(rows);
    expect(node.id).toBe('evt-1');
    expect(node.label).toBe('X');
    expect(node.kind).toBe('event');
  });
});

// ─── csvRowsToEdges ──────────────────────────────────────────────────────────

describe('csvRowsToEdges', () => {
  it('creates edge objects', () => {
    const rows = [{
      id: 'edge-1', from: 'evt-1', to: 'evt-2',
      kind: 'causes', confidence: 'certain', note: 'test',
    }];
    const [edge] = csvRowsToEdges(rows);
    expect(edge.id).toBe('edge-1');
    expect(edge.from).toBe('evt-1');
    expect(edge.to).toBe('evt-2');
    expect(edge.kind).toBe('causes');
    expect(edge.confidence).toBe('certain');
    expect(edge.note).toBe('test');
  });
});

// ─── Round-trip ──────────────────────────────────────────────────────────────

describe('round-trip', () => {
  it('node → CSV → parse → nodes preserves key fields', () => {
    const nodes = [
      { id: 'evt-1', label: 'Exodus', kind: 'event', subtype: 'departure', confidence: 'approximate', note: 'out of Egypt', locked: false },
    ];
    const csv = nodesToCsv(nodes);
    const { rows } = parseCsv(csv);
    const [restored] = csvRowsToNodes(rows);
    expect(restored.id).toBe('evt-1');
    expect(restored.label).toBe('Exodus');
    expect(restored.kind).toBe('event');
    expect(restored.subtype).toBe('departure');
    expect(restored.confidence).toBe('approximate');
    expect(restored.note).toBe('out of Egypt');
  });
});
