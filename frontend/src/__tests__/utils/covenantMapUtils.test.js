import { describe, it, expect } from 'vitest';
import {
    extractCovenantSubgraph,
    computeCovenantLayout,
    covenantStatusColor,
    layoutBounds,
    COVENANT_STATUS_COLORS,
} from '../../utils/covenantMapUtils.js';

function makeCovenant(id, label, status = 'active', start = -1000) {
    return { id, label, kind: 'covenant', status, time: { derived: { start, end: start - 50 } } };
}

function makeNode(id, label, kind = 'person') {
    return { id, label, kind, time: { derived: { start: -900, end: -850 } } };
}

function makeEdge(id, from, to, kind = 'part_of') {
    return { id, from, to, kind };
}

describe('extractCovenantSubgraph', () => {
    it('returns covenants and connected non-covenant nodes', () => {
        const doc = {
            nodes: [
                makeCovenant('c1', 'Abrahamic'),
                makeCovenant('c2', 'Mosaic'),
                makeNode('p1', 'Abraham'),
                makeNode('p2', 'Unrelated'),
            ],
            edges: [
                makeEdge('e1', 'c1', 'c2', 'part_of'),
                makeEdge('e2', 'c1', 'p1', 'covenants'),
            ],
        };
        const result = extractCovenantSubgraph(doc);
        expect(result.covenants).toHaveLength(2);
        expect(result.related.map((n) => n.id)).toContain('p1');
        expect(result.related.map((n) => n.id)).not.toContain('p2');
    });

    it('returns empty when no covenants exist', () => {
        const doc = { nodes: [makeNode('p1')], edges: [] };
        const result = extractCovenantSubgraph(doc);
        expect(result.covenants).toHaveLength(0);
    });
});

describe('computeCovenantLayout', () => {
    it('places single covenant at center', () => {
        const positions = computeCovenantLayout([makeCovenant('c1', 'A')], []);
        expect(positions.get('c1')).toEqual({ x: 0, y: 0, ring: 0 });
    });

    it('places part_of children on ring 1', () => {
        const covenants = [makeCovenant('c1', 'A', 'active', -2000), makeCovenant('c2', 'B', 'active', -1500)];
        const edges = [makeEdge('e1', 'c2', 'c1', 'part_of')];
        const positions = computeCovenantLayout(covenants, edges);
        expect(positions.get('c1').ring).toBe(0);
        expect(positions.get('c2').ring).toBe(1);
    });

    it('handles covenants with no part_of connection (ring 1)', () => {
        const covenants = [makeCovenant('c1', 'A'), makeCovenant('c2', 'B')];
        const positions = computeCovenantLayout(covenants, []);
        expect(positions.get('c1').ring).toBe(0);
        expect(positions.get('c2').ring).toBe(1);
    });
});

describe('covenantStatusColor', () => {
    it('returns correct color for each status', () => {
        expect(covenantStatusColor({ status: 'active' })).toBe(COVENANT_STATUS_COLORS.active);
        expect(covenantStatusColor({ status: 'fulfilled' })).toBe(COVENANT_STATUS_COLORS.fulfilled);
        expect(covenantStatusColor({ status: 'superseded' })).toBe(COVENANT_STATUS_COLORS.superseded);
        expect(covenantStatusColor({ status: 'awaiting' })).toBe(COVENANT_STATUS_COLORS.awaiting);
    });

    it('defaults to active color for unknown status', () => {
        expect(covenantStatusColor({ status: 'weird' })).toBe(COVENANT_STATUS_COLORS.active);
    });
});

describe('layoutBounds', () => {
    it('computes bounds from positions', () => {
        const positions = new Map([
            ['a', { x: -100, y: -50 }],
            ['b', { x: 100, y: 50 }],
        ]);
        const bounds = layoutBounds(positions, 80);
        expect(bounds.minX).toBe(-180);
        expect(bounds.minY).toBe(-130);
        expect(bounds.width).toBe(360);
        expect(bounds.height).toBe(260);
    });

    it('returns default bounds for empty positions', () => {
        const bounds = layoutBounds(new Map(), 80);
        expect(bounds.width).toBe(400);
        expect(bounds.height).toBe(400);
    });
});
