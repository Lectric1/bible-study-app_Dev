// frontend/src/__tests__/utils/importUtils.test.js
import { describe, it, expect } from 'vitest';
import {
  importTimeline,
  importPartial,
  protoGuard,
  parseJson,
  detectFormat,
  checkSchemaVersion,
  validateNodes,
  validateEdges,
  checkIdUniqueness,
  checkNodeCount,
  MAX_FILE_SIZE,
  MAX_NODES,
} from '../../utils/importUtils.js';

// ─── Fixtures ────────────────────────────────────────────────────────────────

function makeNode(overrides = {}) {
  return { id: 'evt-1', kind: 'event', label: 'Test Event', ...overrides };
}

function makeEdge(overrides = {}) {
  return { id: 'edge-1', from: 'evt-1', to: 'evt-2', kind: 'precedes', confidence: 'certain', ...overrides };
}

function makeFullDoc(overrides = {}) {
  return {
    meta: { title: 'Test', schemaVersion: 1, version: 1, defaultChronology: 'thiele', yearRange: [-2000, 0] },
    nodes: [makeNode(), makeNode({ id: 'evt-2', label: 'Second' })],
    edges: [makeEdge()],
    ...overrides,
  };
}

function makePartialDoc(overrides = {}) {
  return {
    nodes: [makeNode(), makeNode({ id: 'evt-2', label: 'Second' })],
    edges: [makeEdge()],
    ...overrides,
  };
}

// ─── parseJson ───────────────────────────────────────────────────────────────

describe('parseJson', () => {
  it('parses valid JSON', () => {
    const result = parseJson('{"a":1}');
    expect(result.ok).toBe(true);
    expect(result.value).toEqual({ a: 1 });
  });

  it('fails on invalid JSON', () => {
    const result = parseJson('{bad');
    expect(result.ok).toBe(false);
    expect(result.error).toContain('JSON parse error');
  });

  it('fails on empty string', () => {
    const result = parseJson('');
    expect(result.ok).toBe(false);
  });
});

// ─── protoGuard ──────────────────────────────────────────────────────────────

describe('protoGuard', () => {
  it('passes clean object', () => {
    expect(protoGuard({ a: { b: [1, 2, { c: 'x' }] } }).ok).toBe(true);
  });

  it('rejects __proto__ key', () => {
    const obj = JSON.parse('{"a":{"__proto__":{}}}'.replace('__proto__', '__proto__'));
    // Build manually to avoid JS engine intercepting
    const raw = {};
    Object.defineProperty(raw, '__proto__', { value: {}, enumerable: true });
    expect(protoGuard(raw).ok).toBe(false);
  });

  it('rejects constructor key', () => {
    const obj = { a: {} };
    obj.a['constructor'] = {};
    // 'constructor' is a normal key here, but our guard flags it
    expect(protoGuard(obj).ok).toBe(false);
  });

  it('rejects prototype key', () => {
    const obj = { prototype: 'x' };
    expect(protoGuard(obj).ok).toBe(false);
  });

  it('passes null and primitives', () => {
    expect(protoGuard(null).ok).toBe(true);
    expect(protoGuard(42).ok).toBe(true);
    expect(protoGuard('str').ok).toBe(true);
  });

  it('passes empty object and array', () => {
    expect(protoGuard({}).ok).toBe(true);
    expect(protoGuard([]).ok).toBe(true);
  });
});

// ─── detectFormat ────────────────────────────────────────────────────────────

describe('detectFormat', () => {
  it('detects full format', () => {
    const result = detectFormat(makeFullDoc());
    expect(result.ok).toBe(true);
    expect(result.format).toBe('full');
  });

  it('detects partial format (nodes + edges)', () => {
    const result = detectFormat(makePartialDoc());
    expect(result.ok).toBe(true);
    expect(result.format).toBe('partial');
  });

  it('detects partial format (nodes only)', () => {
    const result = detectFormat({ nodes: [makeNode()] });
    expect(result.ok).toBe(true);
    expect(result.format).toBe('partial');
  });

  it('rejects non-object', () => {
    expect(detectFormat(null).ok).toBe(false);
    expect(detectFormat('string').ok).toBe(false);
    expect(detectFormat(42).ok).toBe(false);
  });

  it('rejects unrecognized shape', () => {
    expect(detectFormat({ foo: 'bar' }).ok).toBe(false);
  });
});

// ─── checkSchemaVersion ──────────────────────────────────────────────────────

describe('checkSchemaVersion', () => {
  it('passes when version equals current', () => {
    const result = checkSchemaVersion({ meta: { schemaVersion: 1 } });
    expect(result.ok).toBe(true);
    expect(result.needsMigration).toBe(false);
  });

  it('rejects when version is newer', () => {
    const result = checkSchemaVersion({ meta: { schemaVersion: 99 } });
    expect(result.ok).toBe(false);
    expect(result.error).toContain('newer');
  });

  it('flags migration when version is older', () => {
    const result = checkSchemaVersion({ meta: { schemaVersion: 0 } });
    expect(result.ok).toBe(true);
    expect(result.needsMigration).toBe(true);
    expect(result.fromVersion).toBe(0);
  });

  it('passes when meta is missing (partial)', () => {
    const result = checkSchemaVersion({});
    expect(result.ok).toBe(true);
  });
});

// ─── validateNodes ───────────────────────────────────────────────────────────

describe('validateNodes', () => {
  it('passes valid nodes', () => {
    expect(validateNodes([makeNode(), makeNode({ id: 'person-1', kind: 'person', label: 'Moses' })])).toEqual([]);
  });

  it('flags missing id', () => {
    const errors = validateNodes([{ kind: 'event', label: 'X' }]);
    expect(errors.some((e) => e.field === 'id')).toBe(true);
  });

  it('flags empty label', () => {
    const errors = validateNodes([makeNode({ label: '' })]);
    expect(errors.some((e) => e.field === 'label')).toBe(true);
  });

  it('flags invalid kind', () => {
    const errors = validateNodes([makeNode({ kind: 'bogus' })]);
    expect(errors.some((e) => e.field === 'kind')).toBe(true);
  });

  it('flags invalid time.confidence', () => {
    const errors = validateNodes([makeNode({ time: { confidence: 'maybe' } })]);
    expect(errors.some((e) => e.field === 'time.confidence')).toBe(true);
  });

  it('passes valid time.confidence', () => {
    expect(validateNodes([makeNode({ time: { confidence: 'exact' } })])).toEqual([]);
  });

  it('flags invalid covenant status', () => {
    const errors = validateNodes([makeNode({ kind: 'covenant', status: 'expired' })]);
    expect(errors.some((e) => e.field === 'status')).toBe(true);
  });

  it('passes valid covenant status', () => {
    expect(validateNodes([makeNode({ kind: 'covenant', status: 'active' })])).toEqual([]);
  });

  it('flags invalid political trajectory', () => {
    const errors = validateNodes([makeNode({ kind: 'political', trajectory: 'sideways' })]);
    expect(errors.some((e) => e.field === 'trajectory')).toBe(true);
  });

  it('passes valid political trajectory', () => {
    expect(validateNodes([makeNode({ kind: 'political', trajectory: 'rising' })])).toEqual([]);
  });

  it('accumulates multiple errors', () => {
    const errors = validateNodes([makeNode({ id: '', kind: 'bad', label: '' })]);
    expect(errors.length).toBeGreaterThanOrEqual(3);
  });
});

// ─── validateEdges ───────────────────────────────────────────────────────────

describe('validateEdges', () => {
  it('passes valid edges', () => {
    const result = validateEdges([makeEdge()], ['evt-1', 'evt-2']);
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
  });

  it('flags missing from', () => {
    const result = validateEdges([{ id: 'e1', to: 'evt-2', kind: 'precedes', confidence: 'certain' }], ['evt-2']);
    expect(result.errors.some((e) => e.field === 'from')).toBe(true);
  });

  it('flags invalid kind', () => {
    const result = validateEdges([makeEdge({ kind: 'nope' })], ['evt-1', 'evt-2']);
    expect(result.errors.some((e) => e.field === 'kind')).toBe(true);
  });

  it('flags invalid confidence', () => {
    const result = validateEdges([makeEdge({ confidence: 'idk' })], ['evt-1', 'evt-2']);
    expect(result.errors.some((e) => e.field === 'confidence')).toBe(true);
  });

  it('warns on unknown node ref (not error)', () => {
    const result = validateEdges([makeEdge({ from: 'ghost' })], ['evt-1', 'evt-2']);
    expect(result.errors).toEqual([]);
    expect(result.warnings.some((w) => w.field === 'from')).toBe(true);
  });

  it('warns on unknown to ref', () => {
    const result = validateEdges([makeEdge({ to: 'phantom' })], ['evt-1', 'evt-2']);
    expect(result.warnings.some((w) => w.field === 'to')).toBe(true);
  });
});

// ─── checkIdUniqueness ───────────────────────────────────────────────────────

describe('checkIdUniqueness', () => {
  it('passes unique IDs', () => {
    expect(checkIdUniqueness([makeNode(), makeNode({ id: 'evt-2' })], [makeEdge()])).toEqual([]);
  });

  it('flags duplicate node ID', () => {
    const errors = checkIdUniqueness([makeNode(), makeNode()], []);
    expect(errors.some((e) => e.message.includes('Duplicate node'))).toBe(true);
  });

  it('flags duplicate edge ID', () => {
    const errors = checkIdUniqueness([], [makeEdge(), makeEdge()]);
    expect(errors.some((e) => e.message.includes('Duplicate edge'))).toBe(true);
  });
});

// ─── checkNodeCount ──────────────────────────────────────────────────────────

describe('checkNodeCount', () => {
  it('passes under limit', () => {
    expect(checkNodeCount([makeNode()])).toEqual([]);
  });

  it('flags over limit', () => {
    const nodes = Array.from({ length: MAX_NODES + 1 }, (_, i) => makeNode({ id: `n-${i}` }));
    const errors = checkNodeCount(nodes);
    expect(errors.length).toBe(1);
    expect(errors[0].message).toContain('exceeds maximum');
  });
});

// ─── importTimeline (integration) ────────────────────────────────────────────

describe('importTimeline', () => {
  it('imports a valid full doc', () => {
    const text = JSON.stringify(makeFullDoc());
    const result = importTimeline(text, text.length);
    expect(result.ok).toBe(true);
    expect(result.format).toBe('full');
    expect(result.doc).toEqual(makeFullDoc());
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
  });

  it('rejects oversized file', () => {
    const result = importTimeline('{}', MAX_FILE_SIZE + 1);
    expect(result.ok).toBe(false);
    expect(result.errors[0].message).toContain('exceeds');
  });

  it('rejects invalid JSON', () => {
    const result = importTimeline('{bad', 100);
    expect(result.ok).toBe(false);
    expect(result.errors[0].message).toContain('JSON parse error');
  });

  it('rejects proto-pollution', () => {
    const malicious = '{"a":{"constructor":{}},"b":1}';
    const result = importTimeline(malicious, malicious.length);
    expect(result.ok).toBe(false);
    expect(result.errors[0].message).toContain('Proto-pollution');
  });

  it('rejects partial format when full expected', () => {
    const text = JSON.stringify(makePartialDoc());
    const result = importTimeline(text, text.length);
    expect(result.ok).toBe(false);
    expect(result.errors[0].message).toContain('partial');
  });

  it('rejects future schema version', () => {
    const doc = makeFullDoc();
    doc.meta.schemaVersion = 99;
    const result = importTimeline(JSON.stringify(doc), 1000);
    expect(result.ok).toBe(false);
    expect(result.errors[0].message).toContain('newer');
  });

  it('flags needsMigration for older version (fails if no migration registered)', () => {
      const doc = makeFullDoc();
      doc.meta.schemaVersion = 0;
      const result = importTimeline(JSON.stringify(doc), 1000);
      // No v0→v1 migration exists yet, so import fails
      expect(result.ok).toBe(false);
      expect(result.errors[0].message).toContain('No migration registered');
  });

  it('accumulates multiple validation errors', () => {
    const doc = makeFullDoc();
    doc.nodes[0].kind = 'bogus';
    doc.nodes[0].label = '';
    doc.edges[0].confidence = 'idk';
    const result = importTimeline(JSON.stringify(doc), 1000);
    expect(result.ok).toBe(false);
    expect(result.errors.length).toBeGreaterThanOrEqual(3);
  });

  it('returns warnings for unknown edge refs without blocking', () => {
    const doc = makeFullDoc();
    doc.edges[0].to = 'nonexistent';
    const result = importTimeline(JSON.stringify(doc), 1000);
    expect(result.ok).toBe(true);
    expect(result.warnings.length).toBe(1);
  });
});

// ─── importPartial (integration) ─────────────────────────────────────────────

describe('importPartial', () => {
  it('imports valid partial doc', () => {
    const text = JSON.stringify(makePartialDoc());
    const result = importPartial(text, text.length, ['evt-1', 'evt-2']);
    expect(result.ok).toBe(true);
    expect(result.format).toBe('partial');
    expect(result.doc.nodes.length).toBe(2);
  });

  it('resolves edge refs against existing + incoming nodes', () => {
    const partial = { nodes: [makeNode({ id: 'evt-3' })], edges: [makeEdge({ id: 'e1', from: 'evt-1', to: 'evt-3' })] };
    const result = importPartial(JSON.stringify(partial), 100, ['evt-1']);
    expect(result.ok).toBe(true);
    expect(result.warnings).toEqual([]);
  });

  it('warns when edge refs unknown node (not in existing or incoming)', () => {
    const partial = { nodes: [makeNode({ id: 'evt-3' })], edges: [makeEdge({ id: 'e1', from: 'ghost', to: 'evt-3' })] };
    const result = importPartial(JSON.stringify(partial), 100, ['evt-1']);
    expect(result.ok).toBe(true);
    expect(result.warnings.length).toBe(1);
  });

  it('rejects full format when partial expected', () => {
    const text = JSON.stringify(makeFullDoc());
    const result = importPartial(text, text.length);
    expect(result.ok).toBe(false);
    expect(result.errors[0].message).toContain('full timeline');
  });

  it('handles partial with no edges', () => {
    const partial = { nodes: [makeNode()] };
    const result = importPartial(JSON.stringify(partial), 100, []);
    expect(result.ok).toBe(true);
    expect(result.doc.edges).toEqual([]);
  });
});
