import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import NarrativeView from '../components/NarrativeView.jsx';

const baseProps = {
    dispatch: vi.fn(),
    selection: { nodeIds: [], edgeIds: [] },
    select: vi.fn(),
    dimmedIds: new Set(),
    searchOpen: false,
};

function makeNode(id, label, displayOrder = null, start = null, locked = false) {
    return {
        id, label, kind: 'event', displayOrder, locked,
        time: start != null ? { derived: { start, end: start + 10 } } : null,
    };
}

describe('NarrativeView', () => {
    it('renders empty state when no nodes', () => {
        render(<NarrativeView doc={{ nodes: [], edges: [] }} {...baseProps} />);
        expect(screen.getByText('No items to display.')).toBeInTheDocument();
    });

    it('renders a card for each node', () => {
        const doc = {
            nodes: [makeNode('a', 'Alpha', 1, -100), makeNode('b', 'Beta', 2, -80)],
            edges: [],
        };
        render(<NarrativeView doc={doc} {...baseProps} />);
        expect(screen.getByText('Alpha')).toBeInTheDocument();
        expect(screen.getByText('Beta')).toBeInTheDocument();
    });

    it('sorts by displayOrder', () => {
        const doc = {
            nodes: [makeNode('a', 'Alpha', 2, -100), makeNode('b', 'Beta', 1, -80)],
            edges: [],
        };
        const { container } = render(<NarrativeView doc={doc} {...baseProps} />);
        const cards = container.querySelectorAll('[draggable]');
        expect(cards[0].textContent).toContain('Beta');
        expect(cards[1].textContent).toContain('Alpha');
    });

    it('calls select when a card is clicked', () => {
        const select = vi.fn();
        const doc = { nodes: [makeNode('a', 'Alpha', 1, -100)], edges: [] };
        render(<NarrativeView doc={doc} {...baseProps} select={select} />);
        fireEvent.click(screen.getByText('Alpha'));
        expect(select).toHaveBeenCalledWith(['a'], []);
    });

    it('hides filtered nodes when search is active', () => {
        const doc = {
            nodes: [makeNode('a', 'Alpha', 1, -100), makeNode('b', 'Beta', 2, -80)],
            edges: [],
        };
        render(<NarrativeView doc={doc} {...baseProps} dimmedIds={new Set(['b'])} searchOpen={true} />);
        expect(screen.getByText('Alpha')).toBeInTheDocument();
        expect(screen.queryByText('Beta')).not.toBeInTheDocument();
    });

    it('shows lock icon for locked nodes', () => {
        const doc = { nodes: [makeNode('a', 'Locked', 1, -100, true)], edges: [] };
        const { container } = render(<NarrativeView doc={doc} {...baseProps} />);
        expect(container.querySelector('svg.lucide-lock')).toBeInTheDocument();
    });

    it('locked nodes are not draggable', () => {
        const doc = { nodes: [makeNode('a', 'Locked', 1, -100, true)], edges: [] };
        const { container } = render(<NarrativeView doc={doc} {...baseProps} />);
        const card = container.querySelector('[draggable]');
        expect(card?.getAttribute('draggable')).toBe('false');
    });

    it('shows gap label between cards with time gap', () => {
        const doc = {
            nodes: [
                makeNode('a', 'Alpha', 1, -100), // end = -90
                makeNode('b', 'Beta', 2, -50),   // start = -50, gap = 40
            ],
            edges: [],
        };
        render(<NarrativeView doc={doc} {...baseProps} />);
        expect(screen.getByText('+40 yrs')).toBeInTheDocument();
    });

    it('shows item count in status bar', () => {
        const doc = {
            nodes: [makeNode('a', 'A', 1, -100), makeNode('b', 'B', 2, -80)],
            edges: [],
        };
        render(<NarrativeView doc={doc} {...baseProps} />);
        expect(screen.getByText('2 of 2 items')).toBeInTheDocument();
    });

    it('shows kind badge on card', () => {
        const doc = {
            nodes: [{ id: 'a', label: 'Covenant of Grace', kind: 'covenant', displayOrder: 1, time: { derived: { start: -100, end: -90 } } }],
            edges: [],
        };
        render(<NarrativeView doc={doc} {...baseProps} />);
        expect(screen.getByText('Covenant')).toBeInTheDocument();
    });
});
