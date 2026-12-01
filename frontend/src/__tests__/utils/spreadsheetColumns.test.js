import { describe, it, expect } from 'vitest';
import { NODE_COLUMNS, EDGE_COLUMNS, sortItems } from '../../utils/spreadsheetColumns.js';

// ─── Column definitions ──────────────────────────────────────────────────────

describe('NODE_COLUMNS', () => {
  it('has required keys on every column', () => {
    for (const col of NODE_COLUMNS) {
      expect(col).toHaveProperty('key');
      expect(col).toHaveProperty('label');
      expect(col).toHaveProperty('width');
      expect(col).toHaveProperty('minWidth');
      expect(col).toHaveProperty('editable');
      expect(col).toHaveProperty('type');
      expect(col).toHaveProperty('accessor');
    }
  });

  it('id column is not editable', () => {
    const idCol = NODE_COLUMNS.find((c) => c.key === 'id');
    expect(idCol.editable).toBe(false);
  });

  it('kind column has correct enum values', () => {
    const kindCol = NODE_COLUMNS.find((c) => c.key === 'kind');
    expect(kindCol.enum).toEqual(
      ['event', 'span', 'person', 'place', 'covenant', 'book', 'political', 'theme', 'period']
    );
  });

  it('confidence column has correct enum values', () => {
    const confCol = NODE_COLUMNS.find((c) => c.key === 'confidence');
    expect(confCol.enum).toEqual(['exact', 'approximate', 'disputed', 'undated']);
  });

  it('accessor returns label for node', () => {
    const labelCol = NODE_COLUMNS.find((c) => c.key === 'label');
    expect(labelCol.accessor({ label: 'Exodus' })).toBe('Exodus');
  });

  it('accessor handles missing time gracefully', () => {
    const startCol = NODE_COLUMNS.find((c) => c.key === 'time.derived.start');
    expect(startCol.accessor({})).toBe('');
  });

  it('setter for roles splits comma string', () => {
    const rolesCol = NODE_COLUMNS.find((c) => c.key === 'roles');
    expect(rolesCol.setter(null, 'king, prophet')).toEqual({
      path: 'roles',
      value: ['king', 'prophet'],
    });
  });

  it('setter for roles handles empty string', () => {
    const rolesCol = NODE_COLUMNS.find((c) => c.key === 'roles');
    expect(rolesCol.setter(null, '')).toEqual({ path: 'roles', value: [] });
  });

  it('setter for time.derived.start converts to number', () => {
    const startCol = NODE_COLUMNS.find((c) => c.key === 'time.derived.start');
    expect(startCol.setter(null, '1446')).toEqual({
      path: 'time.derived.start',
      value: 1446,
    });
  });

  it('setter for time.derived.start converts empty to null', () => {
    const startCol = NODE_COLUMNS.find((c) => c.key === 'time.derived.start');
    expect(startCol.setter(null, '')).toEqual({
      path: 'time.derived.start',
      value: null,
    });
  });
});

describe('EDGE_COLUMNS', () => {
  it('has required keys on every column', () => {
    for (const col of EDGE_COLUMNS) {
      expect(col).toHaveProperty('key');
      expect(col).toHaveProperty('label');
      expect(col).toHaveProperty('width');
      expect(col).toHaveProperty('minWidth');
      expect(col).toHaveProperty('editable');
      expect(col).toHaveProperty('type');
      expect(col).toHaveProperty('accessor');
    }
  });

  it('from and to are not editable', () => {
    const fromCol = EDGE_COLUMNS.find((c) => c.key === 'from');
    const toCol = EDGE_COLUMNS.find((c) => c.key === 'to');
    expect(fromCol.editable).toBe(false);
    expect(toCol.editable).toBe(false);
  });

  it('kind column includes all 23 edge kinds', () => {
    const kindCol = EDGE_COLUMNS.find((c) => c.key === 'kind');
    expect(kindCol.enum).toHaveLength(23);
    expect(kindCol.enum).toContain('causes');
    expect(kindCol.enum).toContain('prophesies');
    expect(kindCol.enum).toContain('part_of');
  });

  it('confidence enum is correct', () => {
    const confCol = EDGE_COLUMNS.find((c) => c.key === 'confidence');
    expect(confCol.enum).toEqual(['certain', 'probable', 'traditional', 'speculative']);
  });
});

// ─── sortItems ───────────────────────────────────────────────────────────────

describe('sortItems', () => {
  const items = [
    { id: 'a', label: 'Cedar', kind: 'event' },
    { id: 'b', label: 'Aaron', kind: 'person' },
    { id: 'c', label: 'Exodus', kind: 'event' },
  ];
  const labelCol = NODE_COLUMNS.find((c) => c.key === 'label');
  const kindCol = NODE_COLUMNS.find((c) => c.key === 'kind');

  it('returns original when dir is null', () => {
    expect(sortItems(items, labelCol, null)).toBe(items);
  });

  it('sorts ascending alphabetically', () => {
    const sorted = sortItems(items, labelCol, 'asc');
    expect(sorted.map((i) => i.label)).toEqual(['Aaron', 'Cedar', 'Exodus']);
  });

  it('sorts descending alphabetically', () => {
    const sorted = sortItems(items, labelCol, 'desc');
    expect(sorted.map((i) => i.label)).toEqual(['Exodus', 'Cedar', 'Aaron']);
  });

  it('null values sort last in asc', () => {
    const withNull = [{ id: 'x', label: null, kind: 'event' }, { id: 'y', label: 'B', kind: 'event' }];
    const sorted = sortItems(withNull, labelCol, 'asc');
    expect(sorted[0].label).toBe('B');
    expect(sorted[1].label).toBeNull();
  });

  it('does not mutate original array', () => {
    const original = [...items];
    sortItems(items, labelCol, 'asc');
    expect(items).toEqual(original);
  });
});
