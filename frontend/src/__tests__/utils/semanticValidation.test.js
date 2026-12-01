import { describe, it, expect } from 'vitest';
import { validateDocument } from '../../utils/semanticValidation.js';

// ─── Helpers ────────────────────────────────────────────────────────────────

function makeNode(overrides = {}) {
    return {
        id: overrides.id || 'n1',
        kind: overrides.kind || 'event',
        label: overrides.label || 'Test',
        time: overrides.time || undefined,
        ...overrides,
    };
}

function makeEdge(overrides = {}) {
    return {
        id: overrides.id || 'e1',
        from: overrides.from || 'n1',
        to: overrides.to || 'n2',
        kind: overrides.kind || 'causes',
        confidence: 'certain',
        ...overrides,
    };
}

function makeDoc(nodes, edges) {
    return {
        meta: { title: 'Test', schemaVersion: 1, version: 1, defaultChronology: 'thiele', yearRange: [-2000, 100] },
        nodes,
        edges,
    };
}

function time(start, end) {
    return { derived: { start, end: end != null ? end : start }, confidence: 'approximate' };
}

// ─── contains ───────────────────────────────────────────────────────────────

describe('checkContainment', () => {
    it('no warning when parent encloses child', () => {
        const doc = makeDoc(
            [makeNode({ id: 'parent', kind: 'period', time: time(-1000, 0) }),
             makeNode({ id: 'child', kind: 'event', time: time(-500, -400) })],
            [makeEdge({ from: 'parent', to: 'child', kind: 'contains' })]
        );
        const warnings = validateDocument(doc).filter((w) => w.rule === 'contains');
        expect(warnings).toHaveLength(0);
    });

    it('warning when parent is smaller than child', () => {
        const doc = makeDoc(
            [makeNode({ id: 'parent', kind: 'period', label: 'Small Period', time: time(-500, -400) }),
             makeNode({ id: 'child', kind: 'event', label: 'Big Event', time: time(-600, -300) })],
            [makeEdge({ from: 'parent', to: 'child', kind: 'contains' })]
        );
        const warnings = validateDocument(doc).filter((w) => w.rule === 'contains');
        expect(warnings).toHaveLength(1);
        expect(warnings[0].message).toContain('does not fully enclose');
    });

    it('no warning when either node lacks time', () => {
        const doc = makeDoc(
            [makeNode({ id: 'parent', kind: 'period' }),
             makeNode({ id: 'child', kind: 'event', time: time(-500, -400) })],
            [makeEdge({ from: 'parent', to: 'child', kind: 'contains' })]
        );
        const warnings = validateDocument(doc).filter((w) => w.rule === 'contains');
        expect(warnings).toHaveLength(0);
    });
});

// ─── succeeds ───────────────────────────────────────────────────────────────

describe('checkSuccession', () => {
    it('no warning when successor starts after predecessor ends', () => {
        const doc = makeDoc(
            [makeNode({ id: 'pred', label: 'David', time: time(-1010, -970) }),
             makeNode({ id: 'succ', label: 'Solomon', time: time(-970, -931) })],
            [makeEdge({ from: 'pred', to: 'succ', kind: 'succeeds' })]
        );
        const warnings = validateDocument(doc).filter((w) => w.rule === 'succeeds');
        expect(warnings).toHaveLength(0);
    });

    it('warning when successor overlaps predecessor', () => {
        const doc = makeDoc(
            [makeNode({ id: 'pred', label: 'David', time: time(-1010, -970) }),
             makeNode({ id: 'succ', label: 'Solomon', time: time(-980, -931) })],
            [makeEdge({ from: 'pred', to: 'succ', kind: 'succeeds' })]
        );
        const warnings = validateDocument(doc).filter((w) => w.rule === 'succeeds');
        expect(warnings).toHaveLength(1);
        expect(warnings[0].message).toContain('starts at');
    });
});

// ─── synchronizes ───────────────────────────────────────────────────────────

describe('checkSynchronism', () => {
    it('no warning when ranges overlap', () => {
        const doc = makeDoc(
            [makeNode({ id: 'a', label: 'A', time: time(-600, -500) }),
             makeNode({ id: 'b', label: 'B', time: time(-550, -450) })],
            [makeEdge({ from: 'a', to: 'b', kind: 'synchronizes' })]
        );
        const warnings = validateDocument(doc).filter((w) => w.rule === 'synchronizes');
        expect(warnings).toHaveLength(0);
    });

    it('warning when ranges have a gap', () => {
        const doc = makeDoc(
            [makeNode({ id: 'a', label: 'A', time: time(-600, -500) }),
             makeNode({ id: 'b', label: 'B', time: time(-400, -300) })],
            [makeEdge({ from: 'a', to: 'b', kind: 'synchronizes' })]
        );
        const warnings = validateDocument(doc).filter((w) => w.rule === 'synchronizes');
        expect(warnings).toHaveLength(1);
        expect(warnings[0].message).toContain('do not overlap');
        expect(warnings[0].message).toContain('100');
    });
});

// ─── precedes ───────────────────────────────────────────────────────────────

describe('checkPrecedes', () => {
    it('no warning when from ends before to starts', () => {
        const doc = makeDoc(
            [makeNode({ id: 'a', label: 'A', time: time(-600, -500) }),
             makeNode({ id: 'b', label: 'B', time: time(-400, -300) })],
            [makeEdge({ from: 'a', to: 'b', kind: 'precedes' })]
        );
        const warnings = validateDocument(doc).filter((w) => w.rule === 'precedes');
        expect(warnings).toHaveLength(0);
    });

    it('warning when from ends after to starts', () => {
        const doc = makeDoc(
            [makeNode({ id: 'a', label: 'A', time: time(-600, -400) }),
             makeNode({ id: 'b', label: 'B', time: time(-500, -300) })],
            [makeEdge({ from: 'a', to: 'b', kind: 'precedes' })]
        );
        const warnings = validateDocument(doc).filter((w) => w.rule === 'precedes');
        expect(warnings).toHaveLength(1);
        expect(warnings[0].message).toContain('ends at');
    });
});

// ─── causes ─────────────────────────────────────────────────────────────────

describe('checkCausality', () => {
    it('no warning when cause is earlier', () => {
        const doc = makeDoc(
            [makeNode({ id: 'a', label: 'Cause', time: time(-600, -500) }),
             makeNode({ id: 'b', label: 'Effect', time: time(-400, -300) })],
            [makeEdge({ from: 'a', to: 'b', kind: 'causes' })]
        );
        const warnings = validateDocument(doc).filter((w) => w.rule === 'causes');
        expect(warnings).toHaveLength(0);
    });

    it('warning when cause is same or later', () => {
        const doc = makeDoc(
            [makeNode({ id: 'a', label: 'Cause', time: time(-400, -300) }),
             makeNode({ id: 'b', label: 'Effect', time: time(-400, -200) })],
            [makeEdge({ from: 'a', to: 'b', kind: 'causes' })]
        );
        const warnings = validateDocument(doc).filter((w) => w.rule === 'causes');
        expect(warnings).toHaveLength(1);
        expect(warnings[0].message).toContain('not earlier');
    });
});

// ─── span consistency ───────────────────────────────────────────────────────

describe('checkSpanConsistency', () => {
    it('no warning when statedLength matches computed', () => {
        const doc = makeDoc(
            [makeNode({ id: 's', kind: 'span', label: '430 Years', time: time(-1876, -1446), statedLength: 430, statedUnit: 'years' })],
            []
        );
        // Fix: statedLength is on time, not node root
        doc.nodes[0].time.statedLength = 430;
        doc.nodes[0].time.statedUnit = 'years';
        const warnings = validateDocument(doc).filter((w) => w.rule === 'span-consistency');
        expect(warnings).toHaveLength(0);
    });

    it('warning when statedLength differs by more than tolerance', () => {
        const node = makeNode({ id: 's', kind: 'span', label: 'Off Span', time: time(-1876, -1446) });
        node.time.statedLength = 500;
        node.time.statedUnit = 'years';
        const doc = makeDoc([node], []);
        const warnings = validateDocument(doc).filter((w) => w.rule === 'span-consistency');
        expect(warnings).toHaveLength(1);
        expect(warnings[0].message).toContain('stated length');
    });

    it('no warning within tolerance (±1 year)', () => {
        const node = makeNode({ id: 's', kind: 'span', label: 'Close Span', time: time(-1876, -1447) });
        node.time.statedLength = 430;
        node.time.statedUnit = 'years';
        const doc = makeDoc([node], []);
        const warnings = validateDocument(doc).filter((w) => w.rule === 'span-consistency');
        expect(warnings).toHaveLength(0);
    });

    it('no warning for non-span nodes', () => {
        const node = makeNode({ id: 'e', kind: 'event', label: 'Event', time: time(-100, -90) });
        node.time.statedLength = 999;
        const doc = makeDoc([node], []);
        const warnings = validateDocument(doc).filter((w) => w.rule === 'span-consistency');
        expect(warnings).toHaveLength(0);
    });
});

// ─── orphans ────────────────────────────────────────────────────────────────

describe('checkOrphans', () => {
    it('flags node with no edges and no time', () => {
        const doc = makeDoc(
            [makeNode({ id: 'orphan', label: 'Lonely', kind: 'theme' }),
             makeNode({ id: 'connected', label: 'Linked', time: time(-100, -90) })],
            []
        );
        const warnings = validateDocument(doc).filter((w) => w.rule === 'orphan');
        expect(warnings).toHaveLength(1);
        expect(warnings[0].nodeId).toBe('orphan');
        expect(warnings[0].severity).toBe('info');
    });

    it('does not flag node with edges', () => {
        const doc = makeDoc(
            [makeNode({ id: 'a', label: 'A', kind: 'theme' }),
             makeNode({ id: 'b', label: 'B', time: time(-100, -90) })],
            [makeEdge({ from: 'a', to: 'b', kind: 'references' })]
        );
        const warnings = validateDocument(doc).filter((w) => w.rule === 'orphan');
        expect(warnings).toHaveLength(0);
    });

    it('does not flag node with time but no edges', () => {
        const doc = makeDoc(
            [makeNode({ id: 'a', label: 'A', kind: 'theme', time: time(-100, -90) })],
            []
        );
        const warnings = validateDocument(doc).filter((w) => w.rule === 'orphan');
        expect(warnings).toHaveLength(0);
    });
});

// ─── Integration / edge cases ───────────────────────────────────────────────

describe('validateDocument (integration)', () => {
    it('returns empty array for empty doc', () => {
        expect(validateDocument({ nodes: [], edges: [] })).toEqual([]);
        expect(validateDocument(null)).toEqual([]);
        expect(validateDocument(undefined)).toEqual([]);
    });

    it('returns all applicable warnings for a complex doc', () => {
        const doc = makeDoc(
            [
                makeNode({ id: 'p', kind: 'period', label: 'Period', time: time(-500, -400) }),
                makeNode({ id: 'c', kind: 'event', label: 'Child', time: time(-600, -300) }),
                makeNode({ id: 'a', kind: 'span', label: 'Span', time: time(-200, -100) }),
                makeNode({ id: 'x', kind: 'theme', label: 'Orphan Theme' }),
            ],
            [
                makeEdge({ from: 'p', to: 'c', kind: 'contains' }),
            ]
        );
        doc.nodes[2].time.statedLength = 150;
        doc.nodes[2].time.statedUnit = 'years';

        const warnings = validateDocument(doc);
        const rules = warnings.map((w) => w.rule);
        expect(rules).toContain('contains');
        expect(rules).toContain('span-consistency');
        expect(rules).toContain('orphan');
    });
});
