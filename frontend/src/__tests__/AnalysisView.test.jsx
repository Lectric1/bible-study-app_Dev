import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import AnalysisView from '../components/AnalysisView.jsx';

// Mock cytoscape
vi.mock('cytoscape', () => {
    const mockCy = {
        nodes: vi.fn(() => ({ forEach: vi.fn() })),
        on: vi.fn(),
        destroy: vi.fn(),
        addClass: vi.fn(),
        removeClass: vi.fn(),
    };
    return { default: vi.fn(() => mockCy) };
});

const baseProps = {
    selectedNodeIds: new Set(),
    onSelectNode: vi.fn(),
};

function makeNode(id, kind = 'event') {
    return { id, label: id.toUpperCase(), kind };
}

describe('AnalysisView', () => {
    it('renders empty state when no nodes', () => {
        render(<AnalysisView doc={{ nodes: [], edges: [] }} {...baseProps} />);
        expect(screen.getByText('No nodes to analyze.')).toBeInTheDocument();
    });

    it('shows node and edge counts', async () => {
        const doc = {
            nodes: [makeNode('a'), makeNode('b'), makeNode('c')],
       edges: [{ id: 'e1', from: 'a', to: 'b', kind: 'precedes' }],
        };
        render(<AnalysisView doc={doc} {...baseProps} />);
        expect(screen.getAllByText('3').length).toBeGreaterThanOrEqual(1);
        expect(screen.getAllByText('1').length).toBeGreaterThanOrEqual(1);
    });

    it('shows density metric', async () => {
        const doc = {
            nodes: [makeNode('a'), makeNode('b')],
            edges: [{ id: 'e1', from: 'a', to: 'b', kind: 'precedes' }],
        };
        render(<AnalysisView doc={doc} {...baseProps} />);
        // density = 1/(2*1) = 0.5
        expect(screen.getByText('0.500')).toBeInTheDocument();
    });

    it('shows component count', async () => {
        const doc = {
            nodes: [makeNode('a'), makeNode('b')],
       edges: [],
        };
        render(<AnalysisView doc={doc} {...baseProps} />);
        expect(screen.getAllByText('2').length).toBeGreaterThanOrEqual(1);
    });

    it('shows top degree list', async () => {
        const doc = {
            nodes: [makeNode('a'), makeNode('b'), makeNode('c')],
       edges: [
           { id: 'e1', from: 'a', to: 'b', kind: 'precedes' },
           { id: 'e2', from: 'b', to: 'c', kind: 'precedes' },
       ],
        };
        render(<AnalysisView doc={doc} {...baseProps} />);
        expect(screen.getAllByText('B').length).toBeGreaterThanOrEqual(1);
    });

    it('shows longest chain length', async () => {
        const doc = {
            nodes: [makeNode('a'), makeNode('b'), makeNode('c')],
            edges: [
                { id: 'e1', from: 'a', to: 'b', kind: 'precedes' },
                { id: 'e2', from: 'b', to: 'c', kind: 'precedes' },
            ],
        };
        render(<AnalysisView doc={doc} {...baseProps} />);
        expect(screen.getByText('3 nodes')).toBeInTheDocument();
    });

    it('shows highlight mode selector', async () => {
        const doc = {
            nodes: [makeNode('a'), makeNode('b')],
            edges: [{ id: 'e1', from: 'a', to: 'b', kind: 'precedes' }],
        };
        render(<AnalysisView doc={doc} {...baseProps} />);
        expect(screen.getByRole('combobox')).toBeInTheDocument();
    });
});
