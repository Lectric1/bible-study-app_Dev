import { describe, it, expect } from 'vitest';
import {
    degreeCentrality,
    betweennessCentrality,
    connectedComponents,
    edgeDensity,
    longestTemporalChain,
    clusteringCoefficient,
    computeAnalysis,
} from '../../utils/graphMetrics.js';

function makeNode(id, kind = 'event') {
    return { id, label: id, kind };
}

function makeEdge(id, from, to, kind = 'precedes') {
    return { id, from, to, kind };
}

describe('degreeCentrality', () => {
    it('computes in/out/total for a simple chain', () => {
        const nodes = [makeNode('a'), makeNode('b'), makeNode('c')];
        const edges = [makeEdge('e1', 'a', 'b'), makeEdge('e2', 'b', 'c')];
        const degree = degreeCentrality(nodes, edges);
        expect(degree.get('a')).toEqual({ in: 0, out: 1, total: 1 });
        expect(degree.get('b')).toEqual({ in: 1, out: 1, total: 2 });
        expect(degree.get('c')).toEqual({ in: 1, out: 0, total: 1 });
    });

    it('handles isolated nodes', () => {
        const nodes = [makeNode('a'), makeNode('b')];
        const degree = degreeCentrality(nodes, []);
        expect(degree.get('a')).toEqual({ in: 0, out: 0, total: 0 });
    });
});

describe('betweennessCentrality', () => {
    it('gives highest betweenness to the middle node in a chain', () => {
        const nodes = [makeNode('a'), makeNode('b'), makeNode('c')];
        const edges = [makeEdge('e1', 'a', 'b'), makeEdge('e2', 'b', 'c')];
        const bc = betweennessCentrality(nodes, edges);
        expect(bc.get('b')).toBeGreaterThan(bc.get('a'));
        expect(bc.get('b')).toBeGreaterThan(bc.get('c'));
    });

    it('returns 0 for all nodes in a disconnected graph', () => {
        const nodes = [makeNode('a'), makeNode('b')];
        const bc = betweennessCentrality(nodes, []);
        expect(bc.get('a')).toBe(0);
        expect(bc.get('b')).toBe(0);
    });
});

describe('connectedComponents', () => {
    it('finds single component for connected graph', () => {
        const nodes = [makeNode('a'), makeNode('b'), makeNode('c')];
        const edges = [makeEdge('e1', 'a', 'b'), makeEdge('e2', 'b', 'c')];
        const comps = connectedComponents(nodes, edges);
        expect(comps).toHaveLength(1);
        expect(comps[0]).toHaveLength(3);
    });

    it('finds multiple components for disconnected graph', () => {
        const nodes = [makeNode('a'), makeNode('b'), makeNode('c'), makeNode('d')];
        const edges = [makeEdge('e1', 'a', 'b'), makeEdge('e2', 'c', 'd')];
        const comps = connectedComponents(nodes, edges);
        expect(comps).toHaveLength(2);
    });

    it('isolated nodes form their own component', () => {
        const nodes = [makeNode('a'), makeNode('b')];
        const comps = connectedComponents(nodes, []);
        expect(comps).toHaveLength(2);
    });
});

describe('edgeDensity', () => {
    it('returns 0 for single node', () => {
        expect(edgeDensity(1, 0)).toBe(0);
    });

    it('computes directed density', () => {
        // 3 nodes, 2 edges: 2 / (3*2) = 0.333
        expect(edgeDensity(3, 2)).toBeCloseTo(0.333, 2);
    });

    it('max density is 1 for complete directed graph', () => {
        // 3 nodes, 6 edges (complete directed): 6 / (3*2) = 1
        expect(edgeDensity(3, 6)).toBe(1);
    });
});

describe('longestTemporalChain', () => {
    it('finds longest path in a chain', () => {
        const nodes = [makeNode('a'), makeNode('b'), makeNode('c'), makeNode('d')];
        const edges = [
            makeEdge('e1', 'a', 'b'),
            makeEdge('e2', 'b', 'c'),
            makeEdge('e3', 'c', 'd'),
        ];
        const result = longestTemporalChain(nodes, edges);
        expect(result.length).toBe(4);
        expect(result.path).toEqual(['a', 'b', 'c', 'd']);
    });

    it('ignores non-temporal edges', () => {
        const nodes = [makeNode('a'), makeNode('b'), makeNode('c')];
        const edges = [
            makeEdge('e1', 'a', 'b', 'prophesies'),
            makeEdge('e2', 'b', 'c', 'precedes'),
        ];
        const result = longestTemporalChain(nodes, edges);
        expect(result.length).toBe(2); // only b→c is temporal
    });

    it('returns length 1 for no temporal edges', () => {
        const nodes = [makeNode('a'), makeNode('b')];
        const result = longestTemporalChain(nodes, []);
        expect(result.length).toBe(1);
    });
});

describe('clusteringCoefficient', () => {
    it('returns 1 for a triangle', () => {
        const nodes = [makeNode('a'), makeNode('b'), makeNode('c')];
        const edges = [
            makeEdge('e1', 'a', 'b'),
            makeEdge('e2', 'b', 'c'),
            makeEdge('e3', 'a', 'c'),
        ];
        const cc = clusteringCoefficient(nodes, edges);
        expect(cc.get('a')).toBe(1);
        expect(cc.get('b')).toBe(1);
        expect(cc.get('c')).toBe(1);
    });

    it('returns 0 for isolated node', () => {
        const nodes = [makeNode('a'), makeNode('b')];
        const cc = clusteringCoefficient(nodes, []);
        expect(cc.get('a')).toBe(0);
    });
});

describe('computeAnalysis', () => {
    it('returns all metrics for a valid doc', () => {
        const doc = {
            nodes: [makeNode('a'), makeNode('b'), makeNode('c')],
            edges: [makeEdge('e1', 'a', 'b'), makeEdge('e2', 'b', 'c')],
        };
        const result = computeAnalysis(doc);
        expect(result.nodeCount).toBe(3);
        expect(result.edgeCount).toBe(2);
        expect(result.componentCount).toBe(1);
        expect(result.density).toBeCloseTo(0.333, 2);
        expect(result.topDegree).toHaveLength(3);
        expect(result.topDegree[0].id).toBe('b'); // highest degree
        expect(result.longestChain.length).toBe(3);
    });

    it('handles empty doc', () => {
        const result = computeAnalysis({ nodes: [], edges: [] });
        expect(result.nodeCount).toBe(0);
        expect(result.edgeCount).toBe(0);
        expect(result.density).toBe(0);
    });
});
