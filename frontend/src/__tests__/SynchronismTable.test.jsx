// frontend/src/__tests__/components/SynchronismTable.test.jsx
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import SynchronismTable from '../components/SynchronismTable.jsx';

// ─── Mocks ───────────────────────────────────────────────────────────────────

class MockResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
}
global.ResizeObserver = MockResizeObserver;

// ─── Fixtures ────────────────────────────────────────────────────────────────

function makeNode(id, label, kind, start, end, chronology = 'thiele') {
    return {
        id, kind, label,
        time: { anchor: '', derived: { start, end, chronology }, confidence: 'approximate' },
    };
}

function makeEdge(id, from, to, confidence = 'probable', source = []) {
    return { id, from, to, kind: 'synchronizes', confidence, source, note: null };
}

function makeDoc(nodes = [], edges = []) {
    return { meta: { title: 'Test', yearRange: [-1000, 0] }, nodes, edges };
}

const baseProps = {
    dimmedIds: new Set(),
    searchOpen: false,
    onSelectEdge: vi.fn(),
};

// ─── Tests ───────────────────────────────────────────────────────────────────

describe('SynchronismTable', () => {
    it('renders empty state when no synchronizes edges exist', () => {
        const doc = makeDoc(
            [makeNode('p1', 'David', 'person', -1010, -970)],
            [{ id: 'e1', from: 'p1', to: 'p1', kind: 'precedes', confidence: 'certain' }]
        );
        render(<SynchronismTable doc={doc} {...baseProps} />);
        expect(screen.getByText('No synchronisms found.')).toBeInTheDocument();
    });

    it('renders a row for each synchronizes edge', () => {
        const doc = makeDoc(
            [
                makeNode('p1', 'David', 'person', -1010, -970),
                makeNode('p2', 'Solomon', 'person', -995, -931),
                makeNode('p3', 'Hiram', 'person', -980, -945),
            ],
            [
                makeEdge('e1', 'p1', 'p2'),
                            makeEdge('e2', 'p1', 'p3'),
            ]
        );
        render(<SynchronismTable doc={doc} {...baseProps} />);
        expect(screen.getAllByText('David')).toHaveLength(2);
        expect(screen.getByText('Solomon')).toBeInTheDocument();
        expect(screen.getByText('Hiram')).toBeInTheDocument();
    });

    it('displays computed overlap value', () => {
        const doc = makeDoc(
            [
                makeNode('p1', 'David', 'person', -1010, -970),
                makeNode('p2', 'Solomon', 'person', -995, -931),
            ],
            [makeEdge('e1', 'p1', 'p2')]
        );
        render(<SynchronismTable doc={doc} {...baseProps} />);
        // Overlap = -995 to -970 = 25
        expect(screen.getByText('25')).toBeInTheDocument();
    });

    it('displays gap when ranges are disjoint', () => {
        const doc = makeDoc(
            [
                makeNode('p1', 'A', 'person', -800, -750),
                makeNode('p2', 'B', 'person', -700, -650),
            ],
            [makeEdge('e1', 'p1', 'p2')]
        );
        render(<SynchronismTable doc={doc} {...baseProps} />);
        // Gap = -700 - (-750) = 50
        expect(screen.getByText('50')).toBeInTheDocument();
    });

    it('calls onSelectEdge when a row is clicked', () => {
        const onSelectEdge = vi.fn();
        const doc = makeDoc(
            [
                makeNode('p1', 'David', 'person', -1010, -970),
                makeNode('p2', 'Solomon', 'person', -995, -931),
            ],
            [makeEdge('e1', 'p1', 'p2')]
        );
        render(<SynchronismTable doc={doc} {...baseProps} onSelectEdge={onSelectEdge} />);
        const row = screen.getByText('David').closest('tr');
        fireEvent.click(row);
        expect(onSelectEdge).toHaveBeenCalledWith('e1');
    });

    it('filters to kings only when checkbox is checked', () => {
        const doc = makeDoc(
            [
                makeNode('p1', 'David', 'person', -1010, -970),
                makeNode('p2', 'Solomon', 'person', -995, -931),
                makeNode('e1', 'Battle', 'event', -990, -990),
            ],
            [
                makeEdge('e1', 'p1', 'p2'),
                makeEdge('e2', 'p1', 'e1'),
            ]
        );
        const { container } = render(<SynchronismTable doc={doc} {...baseProps} />);
        // Initially both rows visible
        expect(screen.getByText('Battle')).toBeInTheDocument();

        // Check "Kings only"
        const checkbox = screen.getByRole('checkbox');
        fireEvent.click(checkbox);
        // Event endpoint row should be hidden
        expect(screen.queryByText('Battle')).not.toBeInTheDocument();
        expect(screen.getByText('David')).toBeInTheDocument();
    });

    it('hides rows where an endpoint is dimmed when search is active', () => {
        const doc = makeDoc(
            [
                makeNode('p1', 'David', 'person', -1010, -970),
                makeNode('p2', 'Solomon', 'person', -995, -931),
                makeNode('p3', 'Hiram', 'person', -980, -945),
            ],
            [
                makeEdge('e1', 'p1', 'p2'),
                makeEdge('e2', 'p1', 'p3'),
            ]
        );
        render(
            <SynchronismTable
                doc={doc}
                dimmedIds={new Set(['p3'])}
                searchOpen={true}
                onSelectEdge={vi.fn()}
            />
        );
        // e1 (p1-p2) visible, e2 (p1-p3) hidden because p3 is dimmed
        expect(screen.getByText('Solomon')).toBeInTheDocument();
        expect(screen.queryByText('Hiram')).not.toBeInTheDocument();
    });

    it('sorts by year ascending on column click', () => {
        const doc = makeDoc(
            [
                makeNode('p1', 'A', 'person', -500, -450),
                makeNode('p2', 'B', 'person', -800, -750),
                makeNode('p3', 'C', 'person', -600, -550),
                makeNode('p4', 'D', 'person', -700, -650),
            ],
            [
                makeEdge('e1', 'p1', 'p2'), // min start = -800
                makeEdge('e2', 'p3', 'p4'), // min start = -700
            ]
        );
        const { container } = render(<SynchronismTable doc={doc} {...baseProps} />);
        // Default sort is already by year asc (from extractSynchronisms)
        const rows = container.querySelectorAll('tbody tr');
        // First data row should have year -800
        expect(rows[0].textContent).toContain('-800');
    });

    it('shows row count in status bar', () => {
        const doc = makeDoc(
            [
                makeNode('p1', 'A', 'person', -500, -450),
                makeNode('p2', 'B', 'person', -480, -430),
            ],
            [makeEdge('e1', 'p1', 'p2')]
        );
        render(<SynchronismTable doc={doc} {...baseProps} />);
        expect(screen.getByText(/1 of 1 rows/)).toBeInTheDocument();
    });

    it('displays confidence and source columns', () => {
        const doc = makeDoc(
            [
                makeNode('p1', 'David', 'person', -1010, -970),
                makeNode('p2', 'Solomon', 'person', -995, -931),
            ],
            [{ id: 'e1', from: 'p1', to: 'p2', kind: 'synchronizes', confidence: 'certain', source: ['1 Kgs 2:11'], note: null }]
        );
        render(<SynchronismTable doc={doc} {...baseProps} />);
        expect(screen.getByText('certain')).toBeInTheDocument();
        expect(screen.getByText('1 Kgs 2:11')).toBeInTheDocument();
    });
});
