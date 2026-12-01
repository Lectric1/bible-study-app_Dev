// frontend/src/__tests__/utils/conflictUtils.test.js
import { describe, it, expect } from 'vitest';
import { computeConflicts, applyResolutions } from '../../utils/conflictUtils.js';

function makeNode(overrides = {}) {
  return { id: 'evt-1', kind: 'event', label: 'Original', ...overrides };
}

function makeEdge(overrides = {}) {
  return { id: 'edge-1', from: 'evt-1', to: 'evt-2', kind: 'precedes', confidence: 'certain', ...overrides };
}

function makeDoc(overrides = {}) {
  return {
    meta: { title: 'Current', author: 'Me', schemaVersion: 1, version: 1, defaultChronology: 'thiele', yearRange: [-2000, 0] },
    nodes: [makeNode(), makeNode({ id: 'evt-2', label: 'Second' })],
    edges: [makeEdge()],
    ...overrides,
  };
}

describe('computeConflicts', () => {
  it('returns empty when docs are identical', () => {
    const doc = makeDoc();
    expect(computeConflicts(doc, structuredClone(doc))).toEqual([]);
  });

  it('detects meta differences', () => {
    const current = makeDoc();
    const incoming = makeDoc();
    incoming.meta.title = 'Incoming Title';
    const conflicts = computeConflicts(current, incoming);
    expect(conflicts.length).toBe(1);
    expect(conflicts[0].type).toBe('meta');
    expect(conflicts[0].fields.some((f) => f.key === 'title')).toBe(true);
  });

  it('detects node field differences', () => {
    const current = makeDoc();
    const incoming = makeDoc();
    incoming.nodes[0].label = 'Changed';
    const conflicts = computeConflicts(current, incoming);
    expect(conflicts.length).toBe(1);
    expect(conflicts[0].type).toBe('node');
    expect(conflicts[0].id).toBe('evt-1');
    expect(conflicts[0].hardConflict).toBe(false);
    expect(conflicts[0].fields.some((f) => f.key === 'label')).toBe(true);
  });

  it('flags hard conflict on kind mismatch', () => {
    const current = makeDoc();
    const incoming = makeDoc();
    incoming.nodes[0].kind = 'person';
    const conflicts = computeConflicts(current, incoming);
    expect(conflicts[0].hardConflict).toBe(true);
  });

  it('detects edge field differences', () => {
    const current = makeDoc();
    const incoming = makeDoc();
    incoming.edges[0].confidence = 'speculative';
    const conflicts = computeConflicts(current, incoming);
    expect(conflicts[0].type).toBe('edge');
    expect(conflicts[0].fields.some((f) => f.key === 'confidence')).toBe(true);
  });

  it('ignores new nodes (no conflict)', () => {
    const current = makeDoc();
    const incoming = makeDoc();
    incoming.nodes.push(makeNode({ id: 'evt-3', label: 'New' }));
    const conflicts = computeConflicts(current, incoming);
    expect(conflicts.length).toBe(0);
  });

  it('accumulates multiple conflicts', () => {
    const current = makeDoc();
    const incoming = makeDoc();
    incoming.meta.title = 'X';
    incoming.nodes[0].label = 'Y';
    incoming.edges[0].confidence = 'speculative';
    const conflicts = computeConflicts(current, incoming);
    expect(conflicts.length).toBe(3);
  });
});

describe('applyResolutions', () => {
  it('keeps current when useIncoming is false', () => {
    const current = makeDoc();
    const incoming = makeDoc();
    incoming.nodes[0].label = 'Changed';
    const conflicts = computeConflicts(current, incoming);
    // All useIncoming default to false
    const result = applyResolutions(current, incoming, conflicts);
    expect(result.nodes.find((n) => n.id === 'evt-1').label).toBe('Original');
  });

  it('applies incoming when useIncoming is true', () => {
    const current = makeDoc();
    const incoming = makeDoc();
    incoming.nodes[0].label = 'Changed';
    const conflicts = computeConflicts(current, incoming);
    conflicts[0].fields[0].useIncoming = true;
    const result = applyResolutions(current, incoming, conflicts);
    expect(result.nodes.find((n) => n.id === 'evt-1').label).toBe('Changed');
  });

  it('resolves hard conflict with incoming', () => {
    const current = makeDoc();
    const incoming = makeDoc();
    incoming.nodes[0].kind = 'person';
    incoming.nodes[0].label = 'Moses';
    const conflicts = computeConflicts(current, incoming);
    conflicts[0].choice = 'incoming';
    const result = applyResolutions(current, incoming, conflicts);
    expect(result.nodes.find((n) => n.id === 'evt-1').kind).toBe('person');
    expect(result.nodes.find((n) => n.id === 'evt-1').label).toBe('Moses');
  });

  it('resolves hard conflict with current (keeps existing)', () => {
    const current = makeDoc();
    const incoming = makeDoc();
    incoming.nodes[0].kind = 'person';
    const conflicts = computeConflicts(current, incoming);
    conflicts[0].choice = 'current';
    const result = applyResolutions(current, incoming, conflicts);
    expect(result.nodes.find((n) => n.id === 'evt-1').kind).toBe('event');
  });

  it('inserts new nodes from incoming', () => {
    const current = makeDoc();
    const incoming = makeDoc();
    incoming.nodes.push(makeNode({ id: 'evt-3', label: 'New' }));
    const conflicts = computeConflicts(current, incoming);
    const result = applyResolutions(current, incoming, conflicts);
    expect(result.nodes.find((n) => n.id === 'evt-3')).toBeDefined();
    expect(result.nodes.length).toBe(3);
  });

  it('applies meta resolution', () => {
    const current = makeDoc();
    const incoming = makeDoc();
    incoming.meta.title = 'New Title';
    const conflicts = computeConflicts(current, incoming);
    conflicts[0].fields[0].useIncoming = true;
    const result = applyResolutions(current, incoming, conflicts);
    expect(result.meta.title).toBe('New Title');
  });
});
