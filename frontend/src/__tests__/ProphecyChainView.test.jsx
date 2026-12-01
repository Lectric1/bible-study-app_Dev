import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import ProphecyChainView from '../components/ProphecyChainView.jsx';

// Mock d3
vi.mock('d3', () => ({
    select: vi.fn(() => ({
        select: vi.fn(() => ({ node: vi.fn(() => null) })),
        call: vi.fn(),
        on: vi.fn(),
    })),
    zoom: vi.fn(() => ({
        scaleExtent: vi.fn().returnThis(),
        on: vi.fn().returnThis(),
        transform: vi.fn(),
    })),
    zoomIdentity: { translate: vi.fn(() => ({ scale: vi.fn() })), scale: vi.fn() },
}));

const baseProps = {
    selectedNodeIds: new Set(),
    selectedEdgeIds: new Set(),
    dimmedNodeIds: new Set(),
    dimmedEdgeIds: new Set(),
    onSelectNode: vi.fn(),
    onSelectEdge: vi.fn(),
};

function makeDoc(nodes, edges) {
    return { meta: { title: 'T', yearRange: [-1000, 0] }, nodes, edges };
}

describe('ProphecyChainView', () => {
    it('renders empty state when no prophecy edges', () => {
        const doc = makeDoc(
            [{ id: 'a', label: 'A', kind: 'person' }],
            [{ id: 'e1', from: 'a', to: 'a', kind: 'precedes', confidence: 'certain' }]
        );
        render(<ProphecyChainView doc={doc} {...baseProps} />);
        expect(screen.getByText('No prophecy edges found.')).toBeInTheDocument();
    });

    it('renders nodes for a valid prophecy DAG', () => {
        const doc = makeDoc(
            [
                { id: 'a', label: 'Isaiah', kind: 'person' },
                { id: 'b', label: 'Messiah', kind: 'person' },
            ],
            [{ id: 'e1', from: 'a', to: 'b', kind: 'prophesies', confidence: 'certain' }]
        );
        render(<ProphecyChainView doc={doc} {...baseProps} />);
        expect(screen.getByText('Isaiah')).toBeInTheDocument();
        expect(screen.getByText('Messiah')).toBeInTheDocument();
    });

    it('shows node count and edge count in toolbar', () => {
        const doc = makeDoc(
            [
                { id: 'a', label: 'A', kind: 'person' },
                { id: 'b', label: 'B', kind: 'person' },
            ],
            [{ id: 'e1', from: 'a', to: 'b', kind: 'fulfills', confidence: 'certain' }]
        );
        render(<ProphecyChainView doc={doc} {...baseProps} />);
        expect(screen.getAllByText(/2 nodes/).length).toBeGreaterThanOrEqual(1);
        expect(screen.getAllByText(/1 edges/).length).toBeGreaterThanOrEqual(1);
    });

    it('shows cycle warning when cycle detected', () => {
        const doc = makeDoc(
            [
                { id: 'a', label: 'A', kind: 'person' },
                { id: 'b', label: 'B', kind: 'person' },
            ],
            [
                { id: 'e1', from: 'a', to: 'b', kind: 'prophesies', confidence: 'certain' },
                { id: 'e2', from: 'b', to: 'a', kind: 'fulfills', confidence: 'speculative' },
            ]
        );
        render(<ProphecyChainView doc={doc} {...baseProps} />);
        expect(screen.getByText(/Cycle detected/)).toBeInTheDocument();
    });

    it('shows longest chain in toolbar', () => {
        const doc = makeDoc(
            [
                { id: 'a', label: 'A', kind: 'person' },
                { id: 'b', label: 'B', kind: 'person' },
                { id: 'c', label: 'C', kind: 'person' },
            ],
            [
                { id: 'e1', from: 'a', to: 'b', kind: 'prophesies', confidence: 'certain' },
                { id: 'e2', from: 'b', to: 'c', kind: 'fulfills', confidence: 'certain' },
            ]
        );
        render(<ProphecyChainView doc={doc} {...baseProps} />);
        expect(screen.getByText(/longest chain: 3/)).toBeInTheDocument();
    });

    it('shows legend with edge kinds', () => {
        const doc = makeDoc(
            [{ id: 'a', label: 'A', kind: 'person' }, { id: 'b', label: 'B', kind: 'person' }],
            [{ id: 'e1', from: 'a', to: 'b', kind: 'prophesies', confidence: 'certain' }]
        );
        render(<ProphecyChainView doc={doc} {...baseProps} />);
        expect(screen.getByText('prophesies')).toBeInTheDocument();
        expect(screen.getByText('fulfills')).toBeInTheDocument();
        expect(screen.getByText('types')).toBeInTheDocument();
    });
});
