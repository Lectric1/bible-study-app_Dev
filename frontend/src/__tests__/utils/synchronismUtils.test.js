// frontend/src/__tests__/utils/synchronismUtils.test.js
import { describe, it, expect } from 'vitest';
import {
    extractSynchronisms,
    computeOverlap,
    filterByKind,
    SYNC_COLUMNS,
} from '../../utils/synchronismUtils.js';

// ─── Fixtures ────────────────────────────────────────────────────────────────

function makeNode(id, label, kind, start, end, chronology = 'thiele', anchor = '') {
    return {
        id,
        kind,
        label,
        time: {
            anchor,
            derived: { start, end, chronology },
            confidence: 'approximate',
        },
    };
}

function makeEdge(id, from, to, kind = 'synchronizes', confidence = 'probable', source = [], note = null) {
    return { id, from, to, kind, confidence, source, note };
}

function makeDoc(nodes = [], edges = []) {
    return { meta: { title: 'Test', yearRange: [-1000, 0] }, nodes, edges };
}

// ─── computeOverlap ──────────────────────────────────────────────────────────

describe('computeOverlap', () => {
    it('returns overlap when ranges intersect', () => {
        const { overlap, gap } = computeOverlap(
            { start: -735, end: -698 },
            { start: -715, end: -686 }
        );
        expect(overlap).toBe(17); // -715 to -698
        expect(gap).toBe(0);
    });

    it('returns gap when ranges are disjoint', () => {
        const { overlap, gap } = computeOverlap(
            { start: -735, end: -700 },
            { start: -680, end: -650 }
        );
        expect(overlap).toBe(0);
        expect(gap).toBe(20); // -700 to -680
    });

    it('returns zero overlap and zero gap when ranges touch', () => {
        const { overlap, gap } = computeOverlap(
            { start: -735, end: -700 },
            { start: -700, end: -650 }
        );
        expect(overlap).toBe(0);
        expect(gap).toBe(0);
    });

    it('handles one range fully containing the other', () => {
        const { overlap, gap } = computeOverlap(
            { start: -800, end: -600 },
            { start: -750, end: -650 }
        );
        expect(overlap).toBe(100); // -750 to -650
        expect(gap).toBe(0);
    });

    it('handles identical ranges', () => {
        const { overlap, gap } = computeOverlap(
            { start: -700, end: -650 },
            { start: -700, end: -650 }
        );
        expect(overlap).toBe(50);
        expect(gap).toBe(0);
    });
});

// ─── extractSynchronisms ─────────────────────────────────────────────────────

describe('extractSynchronisms', () => {
    it('returns empty array when no synchronizes edges exist', () => {
        const doc = makeDoc(
            [makeNode('p1', 'David', 'person', -1010, -970)],
            [makeEdge('e1', 'p1', 'p1', 'precedes')]
        );
        expect(extractSynchronisms(doc)).toEqual([]);
    });

    it('extracts a single synchronism row with correct fields', () => {
        const doc = makeDoc(
            [
                makeNode('p1', 'David', 'person', -1010, -970, 'thiele', '2 Sam 5:4'),
                makeNode('p2', 'Solomon', 'person', -995, -931, 'thiele', '1 Kgs 11:42'),
            ],
            [makeEdge('e1', 'p1', 'p2', 'synchronizes', 'certain', ['1 Kgs 2:11'], '25 years overlap')]
        );

        const rows = extractSynchronisms(doc);
        expect(rows).toHaveLength(1);
        expect(rows[0]).toEqual({
            edgeId: 'e1',
            from: { id: 'p1', label: 'David', kind: 'person', start: -1010, end: -970, chronology: 'thiele', anchor: '2 Sam 5:4' },
            to: { id: 'p2', label: 'Solomon', kind: 'person', start: -995, end: -931, chronology: 'thiele', anchor: '1 Kgs 11:42' },
            overlap: 25,
            gap: 0,
            confidence: 'certain',
            source: ['1 Kgs 2:11'],
            note: '25 years overlap',
        });
    });

    it('skips edges where a node reference is missing', () => {
        const doc = makeDoc(
            [makeNode('p1', 'David', 'person', -1010, -970)],
            [makeEdge('e1', 'p1', 'p999', 'synchronizes')]
        );
        expect(extractSynchronisms(doc)).toEqual([]);
    });

    it('skips edges where a node has no derived time', () => {
        const doc = makeDoc(
            [
                makeNode('p1', 'David', 'person', -1010, -970),
                { id: 'p2', kind: 'person', label: 'Mystery', time: null },
            ],
            [makeEdge('e1', 'p1', 'p2', 'synchronizes')]
        );
        expect(extractSynchronisms(doc)).toEqual([]);
    });

    it('treats missing end as point event (end = start)', () => {
        const doc = makeDoc(
            [
                makeNode('p1', 'David', 'person', -1010, -970),
                {
                    id: 'p2', kind: 'person', label: 'Event',
                    time: { anchor: '', derived: { start: -950, chronology: 'standard' }, confidence: 'exact' },
                },
            ],
            [makeEdge('e1', 'p1', 'p2', 'synchronizes')]
        );

        const rows = extractSynchronisms(doc);
        expect(rows).toHaveLength(1);
        expect(rows[0].to.end).toBe(-950); // end defaults to start
        expect(rows[0].overlap).toBe(0);
        expect(rows[0].gap).toBe(20); // -970 to -950 → gap = 20? No: p1 ends -970, p2 is at -950. gap = -950 - (-970) = 20
    });

    it('sorts rows by earliest start year ascending', () => {
        const doc = makeDoc(
            [
                makeNode('p1', 'A', 'person', -500, -450),
                makeNode('p2', 'B', 'person', -800, -750),
                makeNode('p3', 'C', 'person', -600, -550),
                makeNode('p4', 'D', 'person', -700, -650),
            ],
            [
                makeEdge('e1', 'p1', 'p2', 'synchronizes'), // min start = -800
                makeEdge('e2', 'p3', 'p4', 'synchronizes'), // min start = -700
            ]
        );

        const rows = extractSynchronisms(doc);
        expect(rows).toHaveLength(2);
        expect(rows[0].edgeId).toBe('e1'); // -800 first
        expect(rows[1].edgeId).toBe('e2'); // -700 second
    });

    it('ignores non-synchronizes edge kinds', () => {
        const doc = makeDoc(
            [
                makeNode('p1', 'A', 'person', -500, -450),
                makeNode('p2', 'B', 'person', -480, -430),
            ],
            [
                makeEdge('e1', 'p1', 'p2', 'precedes'),
                makeEdge('e2', 'p1', 'p2', 'causes'),
                makeEdge('e3', 'p1', 'p2', 'synchronizes'),
            ]
        );

        const rows = extractSynchronisms(doc);
        expect(rows).toHaveLength(1);
        expect(rows[0].edgeId).toBe('e3');
    });
});

// ─── filterByKind ────────────────────────────────────────────────────────────

describe('filterByKind', () => {
    it('keeps rows where both endpoints match allowed kinds', () => {
        const rows = [
            { edgeId: 'e1', from: { kind: 'person' }, to: { kind: 'person' } },
            { edgeId: 'e2', from: { kind: 'person' }, to: { kind: 'event' } },
            { edgeId: 'e3', from: { kind: 'political' }, to: { kind: 'person' } },
        ];
        const filtered = filterByKind(rows);
        expect(filtered.map((r) => r.edgeId)).toEqual(['e1', 'e3']);
    });

    it('accepts custom kind list', () => {
        const rows = [
            { edgeId: 'e1', from: { kind: 'event' }, to: { kind: 'event' } },
            { edgeId: 'e2', from: { kind: 'person' }, to: { kind: 'person' } },
        ];
        const filtered = filterByKind(rows, ['event']);
        expect(filtered.map((r) => r.edgeId)).toEqual(['e1']);
    });
});

// ─── SYNC_COLUMNS ────────────────────────────────────────────────────────────

describe('SYNC_COLUMNS', () => {
    it('has expected keys', () => {
        const keys = SYNC_COLUMNS.map((c) => c.key);
        expect(keys).toEqual(['year', 'fromLabel', 'fromRange', 'toLabel', 'toRange', 'overlap', 'gap', 'confidence', 'source']);
    });

    it('accessors return correct values for a sample row', () => {
        const row = {
            edgeId: 'e1',
            from: { id: 'p1', label: 'David', kind: 'person', start: -1010, end: -970, chronology: 'thiele', anchor: '' },
            to: { id: 'p2', label: 'Solomon', kind: 'person', start: -995, end: -931, chronology: 'thiele', anchor: '' },
            overlap: 15,
            gap: 0,
            confidence: 'certain',
            source: ['1 Kgs 2:11'],
            note: null,
        };
        const byKey = new Map(SYNC_COLUMNS.map((c) => [c.key, c]));
        expect(byKey.get('year').accessor(row)).toBe(-1010);
        expect(byKey.get('fromLabel').accessor(row)).toBe('David');
        expect(byKey.get('toRange').accessor(row)).toBe('-995–-931');
        expect(byKey.get('overlap').accessor(row)).toBe(15);
        expect(byKey.get('gap').accessor(row)).toBe('—'); // 0 → falsy → '—'
        expect(byKey.get('source').accessor(row)).toBe('1 Kgs 2:11');
    });
});
