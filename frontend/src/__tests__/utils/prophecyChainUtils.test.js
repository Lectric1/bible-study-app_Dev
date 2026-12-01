import { describe, it, expect } from 'vitest';
import {
    extractProphecySubgraph,
    topologicalSort,
    findCycleEdge,
    assignLayers,
    reduceCrossings,
    longestChain,
    computeProphecyLayout,
} from '../../utils/prophecyChainUtils.js';

function makeNode(id, label, kind = 'person') {
    return { id, label, kind };
}

function makeEdge(id, from, to, kind = 'prophesies', confidence = 'certain') {
    return { id, from, to, kind, confidence };
}

function makeDoc(nodes, edges) {
    return { meta: { title: 'T', yearRange: [-1000, 0] }, nodes, edges };
}

describe('extractProphecySubgraph', () => {
    it('returns only prophecy-kind edges and their endpoints', () => {
        const doc = makeDoc(
            [makeNode('a'), makeNode('b'), makeNode('c')],
            [
                makeEdge('e1', 'a', 'b', 'prophesies'),
                makeEdge('e2', 'b', 'c', 'precedes'),
                makeEdge('e3', 'a', 'c', 'fulfills'),
            ]
        );
        const result = extractProphecySubgraph(doc);
        expect(result.edges).toHaveLength(2);
        expect(result.nodeIds).toEqual(new Set(['a', 'b', 'c']));
        expect(result.nodes).toHaveLength(3);
    });

    it('returns empty when no prophecy edges exist', () => {
        const doc = makeDoc(
            [makeNode('a'), makeNode('b')],
            [makeEdge('e1', 'a', 'b', 'precedes')]
        );
        const result = extractProphecySubgraph(doc);
        expect(result.nodes).toHaveLength(0);
        expect(result.edges).toHaveLength(0);
    });
});

describe('topologicalSort', () => {
    it('sorts a simple chain', () => {
        const order = topologicalSort(['a', 'b', 'c'], [
            { from: 'a', to: 'b' },
            { from: 'b', to: 'c' },
        ]);
        expect(order).toEqual(['a', 'b', 'c']);
    });

    it('returns null on cycle', () => {
        const order = topologicalSort(['a', 'b'], [
            { from: 'a', to: 'b' },
            { from: 'b', to: 'a' },
        ]);
        expect(order).toBeNull();
    });

    it('handles disconnected nodes', () => {
        const order = topologicalSort(['a', 'b', 'c'], [
            { from: 'a', to: 'b' },
        ]);
        expect(order).toContain('a');
        expect(order.indexOf('a')).toBeLessThan(order.indexOf('b'));
        expect(order).toContain('c');
    });
});

describe('findCycleEdge', () => {
    it('finds the lowest-confidence edge in a cycle', () => {
        const edge = findCycleEdge(['a', 'b', 'c'], [
            { id: 'e1', from: 'a', to: 'b', confidence: 'certain' },
            { id: 'e2', from: 'b', to: 'c', confidence: 'speculative' },
            { id: 'e3', from: 'c', to: 'a', confidence: 'probable' },
        ]);
        expect(edge.id).toBe('e2');
    });

    it('returns null when no cycle exists', () => {
        const edge = findCycleEdge(['a', 'b'], [
            { id: 'e1', from: 'a', to: 'b', confidence: 'certain' },
        ]);
        expect(edge).toBeNull();
    });
});

describe('assignLayers', () => {
    it('assigns layer 0 to sources and increments along edges', () => {
        const layers = assignLayers(['a', 'b', 'c'], [
            { from: 'a', to: 'b' },
            { from: 'b', to: 'c' },
        ]);
        expect(layers.get('a')).toBe(0);
        expect(layers.get('b')).toBe(1);
        expect(layers.get('c')).toBe(2);
    });

    it('uses longest path for diamond shapes', () => {
        const layers = assignLayers(['a', 'b', 'c', 'd'], [
            { from: 'a', to: 'b' },
            { from: 'a', to: 'c' },
            { from: 'b', to: 'd' },
            { from: 'c', to: 'd' },
        ]);
        expect(layers.get('a')).toBe(0);
        expect(layers.get('d')).toBe(2);
    });
});

describe('reduceCrossings', () => {
    it('returns a position for every node', () => {
        const layers = new Map([['a', 0], ['b', 1], ['c', 1]]);
        const pos = reduceCrossings(layers, [{ from: 'a', to: 'b' }, { from: 'a', to: 'c' }], 1);
        expect(pos.has('a')).toBe(true);
        expect(pos.has('b')).toBe(true);
        expect(pos.has('c')).toBe(true);
    });
});

describe('longestChain', () => {
    it('computes chain length in a linear DAG', () => {
        expect(longestChain(['a', 'b', 'c', 'd'], [
            { from: 'a', to: 'b' },
            { from: 'b', to: 'c' },
            { from: 'c', to: 'd' },
        ])).toBe(4);
    });

    it('handles disconnected nodes', () => {
        expect(longestChain(['a', 'b'], [])).toBe(1);
    });
});

describe('computeProphecyLayout', () => {
    it('returns full layout for a valid DAG', () => {
        const doc = makeDoc(
            [makeNode('a'), makeNode('b'), makeNode('c')],
            [makeEdge('e1', 'a', 'b'), makeEdge('e2', 'b', 'c')]
        );
        const layout = computeProphecyLayout(doc);
        expect(layout.nodes).toHaveLength(3);
        expect(layout.edges).toHaveLength(2);
        expect(layout.hasCycle).toBe(false);
        expect(layout.maxLayer).toBe(2);
        expect(layout.longestChain).toBe(3);
    });

    it('detects and breaks cycles', () => {
        const doc = makeDoc(
            [makeNode('a'), makeNode('b')],
            [
                makeEdge('e1', 'a', 'b', 'prophesies', 'certain'),
                makeEdge('e2', 'b', 'a', 'fulfills', 'speculative'),
            ]
        );
        const layout = computeProphecyLayout(doc);
        expect(layout.hasCycle).toBe(true);
        expect(layout.cycleEdge.id).toBe('e2');
    });
});
