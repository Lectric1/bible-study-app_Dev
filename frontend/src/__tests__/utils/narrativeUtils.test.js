import { describe, it, expect } from 'vitest';
import {
    sortByDisplayOrder,
    computeNarrativeGaps,
    computeReorderPatches,
    getNarrativeOrder,
} from '../../utils/narrativeUtils.js';

function makeNode(id, label, displayOrder = null, start = null) {
    return {
        id, label, kind: 'event',
        displayOrder,
        time: start != null ? { derived: { start, end: start + 10 } } : null,
    };
}

describe('sortByDisplayOrder', () => {
    it('sorts by displayOrder ascending', () => {
        const nodes = [
            makeNode('a', 'A', 3),
            makeNode('b', 'B', 1),
            makeNode('c', 'C', 2),
        ];
        const sorted = sortByDisplayOrder(nodes);
        expect(sorted.map((n) => n.id)).toEqual(['b', 'c', 'a']);
    });

    it('puts null displayOrder nodes at the end, sorted by time', () => {
        const nodes = [
            makeNode('a', 'A', 1, -500),
            makeNode('b', 'B', null, -800),
            makeNode('c', 'C', null, -600),
        ];
        const sorted = sortByDisplayOrder(nodes);
        expect(sorted.map((n) => n.id)).toEqual(['a', 'b', 'c']);
    });

    it('handles all-null displayOrder (sorts by time)', () => {
        const nodes = [
            makeNode('a', 'A', null, -300),
            makeNode('b', 'B', null, -100),
            makeNode('c', 'C', null, -200),
        ];
        const sorted = sortByDisplayOrder(nodes);
        expect(sorted.map((n) => n.id)).toEqual(['a', 'c', 'b']);
    });

    it('handles nodes with no time at all', () => {
        const nodes = [
            makeNode('a', 'A', null, null),
            makeNode('b', 'B', null, -100),
        ];
        const sorted = sortByDisplayOrder(nodes);
        expect(sorted[0].id).toBe('b');
        expect(sorted[1].id).toBe('a');
    });

    it('does not mutate the input array', () => {
        const nodes = [makeNode('a', 'A', 2), makeNode('b', 'B', 1)];
        const copy = [...nodes];
        sortByDisplayOrder(nodes);
        expect(nodes).toEqual(copy);
    });
});

describe('computeNarrativeGaps', () => {
    it('returns null gap for first item', () => {
        const nodes = [makeNode('a', 'A', 1, -100)];
        const gaps = computeNarrativeGaps(nodes);
        expect(gaps[0]).toEqual({ gap: null, label: null });
    });

    it('computes positive gap between consecutive items', () => {
        const nodes = [
            makeNode('a', 'A', 1, -100), // end = -90
            makeNode('b', 'B', 2, -50),  // start = -50, gap = -50 - (-90) = 40
        ];
        const gaps = computeNarrativeGaps(nodes);
        expect(gaps[1].gap).toBe(40);
        expect(gaps[1].label).toBe('+40 yrs');
    });

    it('returns null label for negative or zero gap', () => {
        const nodes = [
            makeNode('a', 'A', 1, -100), // end = -90
            makeNode('b', 'B', 2, -95),  // start = -95, gap = -95 - (-90) = -5
        ];
        const gaps = computeNarrativeGaps(nodes);
        expect(gaps[1].gap).toBe(-5);
        expect(gaps[1].label).toBeNull();
    });

    it('returns null when either item lacks derived time', () => {
        const nodes = [
            makeNode('a', 'A', 1, -100),
            makeNode('b', 'B', 2, null),
        ];
        const gaps = computeNarrativeGaps(nodes);
        expect(gaps[1]).toEqual({ gap: null, label: null });
    });
});

describe('computeReorderPatches', () => {
    it('returns empty array when order is unchanged', () => {
        const patches = computeReorderPatches(['a', 'b', 'c'], ['a', 'b', 'c']);
        expect(patches).toEqual([]);
    });

    it('returns patches for moved items', () => {
        const patches = computeReorderPatches(['a', 'b', 'c'], ['b', 'a', 'c']);
        expect(patches).toEqual([
            { id: 'b', path: 'displayOrder', value: 1 },
            { id: 'a', path: 'displayOrder', value: 2 },
        ]);
    });

    it('handles full reversal', () => {
        const patches = computeReorderPatches(['a', 'b', 'c'], ['c', 'b', 'a']);
        expect(patches).toEqual([
            { id: 'c', path: 'displayOrder', value: 1 },
            { id: 'a', path: 'displayOrder', value: 3 },
        ]);
    });
});

describe('getNarrativeOrder', () => {
    it('returns IDs in display order', () => {
        const nodes = [
            makeNode('a', 'A', 2, -100),
            makeNode('b', 'B', 1, -200),
        ];
        expect(getNarrativeOrder(nodes)).toEqual(['b', 'a']);
    });
});
