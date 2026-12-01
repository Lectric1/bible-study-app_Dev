import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import CovenantMapView from '../components/CovenantMapView.jsx';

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
    onSelectNode: vi.fn(),
    onSelectEdge: vi.fn(),
};

describe('CovenantMapView', () => {
    it('renders empty state when no covenants', () => {
        const doc = {
            nodes: [{ id: 'a', label: 'A', kind: 'person' }],
            edges: [],
        };
        render(<CovenantMapView doc={doc} {...baseProps} />);
        expect(screen.getByText('No covenants found.')).toBeInTheDocument();
    });

    it('renders covenant nodes', () => {
        const doc = {
            nodes: [
                { id: 'c1', label: 'Abrahamic', kind: 'covenant', status: 'active', time: { derived: { start: -2000, end: -1950 } } },
                { id: 'c2', label: 'Mosaic', kind: 'covenant', status: 'fulfilled', time: { derived: { start: -1450, end: -1400 } } },
            ],
            edges: [{ id: 'e1', from: 'c2', to: 'c1', kind: 'part_of' }],
        };
        render(<CovenantMapView doc={doc} {...baseProps} />);
        expect(screen.getByText('Abrahamic')).toBeInTheDocument();
        expect(screen.getByText('Mosaic')).toBeInTheDocument();
    });

    it('shows status in toolbar count', () => {
        const doc = {
            nodes: [
                { id: 'c1', label: 'A', kind: 'covenant', status: 'active', time: { derived: { start: -2000, end: -1950 } } },
            ],
            edges: [],
        };
        render(<CovenantMapView doc={doc} {...baseProps} />);
        expect(screen.getAllByText(/1 covenants/).length).toBeGreaterThanOrEqual(1);
    });

    it('shows status legend', () => {
        const doc = {
            nodes: [{ id: 'c1', label: 'A', kind: 'covenant', status: 'active', time: { derived: { start: -2000, end: -1950 } } }],
            edges: [],
        };
        render(<CovenantMapView doc={doc} {...baseProps} />);
        expect(screen.getAllByText('active').length).toBeGreaterThanOrEqual(1);
        expect(screen.getByText('fulfilled')).toBeInTheDocument();
        expect(screen.getByText('superseded')).toBeInTheDocument();
        expect(screen.getByText('awaiting')).toBeInTheDocument();
    });

    it('shows covenant status text inside hexagon', () => {
        const doc = {
            nodes: [{ id: 'c1', label: 'Abrahamic', kind: 'covenant', status: 'active', time: { derived: { start: -2000, end: -1950 } } }],
            edges: [],
        };
        const { container } = render(<CovenantMapView doc={doc} {...baseProps} />);
        const svgTexts = container.querySelectorAll('svg text');
        const statusText = Array.from(svgTexts).find((t) => t.textContent === 'active');
        expect(statusText).not.toBeNull();
    });

    it('shows related nodes connected to covenants', () => {
        const doc = {
            nodes: [
                { id: 'c1', label: 'Abrahamic', kind: 'covenant', status: 'active', time: { derived: { start: -2000, end: -1950 } } },
                { id: 'p1', label: 'Abraham', kind: 'person', time: { derived: { start: -2000, end: -1900 } } },
            ],
            edges: [{ id: 'e1', from: 'c1', to: 'p1', kind: 'covenants' }],
        };
        render(<CovenantMapView doc={doc} {...baseProps} />);
        expect(screen.getByText('Abraham')).toBeInTheDocument();
    });
});
