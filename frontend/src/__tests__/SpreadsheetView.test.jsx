import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import SpreadsheetView from '../components/SpreadsheetView.jsx';

// ─── Fixtures ────────────────────────────────────────────────────────────────
global.ResizeObserver = class { observe() {} disconnect() {} };
const mockDoc = {
  meta: { title: 'Test', yearRange: [-2000, 100] },
  nodes: [
    { id: 'evt-1', label: 'Exodus', kind: 'event', subtype: 'departure', confidence: 'approximate', locked: false, note: 'out' },
    { id: 'person-1', label: 'Moses', kind: 'person', roles: ['prophet', 'leader'], confidence: 'exact', locked: true, note: '' },
    { id: 'evt-2', label: 'Sinai', kind: 'event', confidence: 'disputed', locked: false, note: 'mountain' },
  ],
  edges: [
    { id: 'edge-1', from: 'evt-1', to: 'evt-2', kind: 'causes', confidence: 'certain', note: '' },
    { id: 'edge-2', from: 'person-1', to: 'evt-1', kind: 'governs', confidence: 'probable', note: 'led' },
  ],
};

function makeProps(overrides = {}) {
  return {
    doc: mockDoc,
    dispatch: vi.fn(),
    selection: { nodeIds: [], edgeIds: [] },
    select: vi.fn(),
    toggleSelectNode: vi.fn(),
    toggleSelectEdge: vi.fn(),
    dimmedIds: new Set(),
    searchOpen: false,
    ...overrides,
  };
}

// ─── Rendering ───────────────────────────────────────────────────────────────

describe('SpreadsheetView', () => {
  it('renders node rows by default', () => {
    render(<SpreadsheetView {...makeProps()} />);
    expect(screen.getByText('Exodus')).toBeInTheDocument();
    expect(screen.getByText('Moses')).toBeInTheDocument();
    expect(screen.getByText('Sinai')).toBeInTheDocument();
  });

  it('shows node count in tab', () => {
    render(<SpreadsheetView {...makeProps()} />);
    expect(screen.getByText(/Nodes \(3\)/)).toBeInTheDocument();
  });

  it('shows edge count in tab', () => {
    render(<SpreadsheetView {...makeProps()} />);
    expect(screen.getByText(/Edges \(2\)/)).toBeInTheDocument();
  });

  it('switches to edges tab', () => {
    render(<SpreadsheetView {...makeProps()} />);
    fireEvent.click(screen.getByText(/Edges \(2\)/));
    expect(screen.getByText('edge-1')).toBeInTheDocument();
    expect(screen.getByText('edge-2')).toBeInTheDocument();
  });

  it('shows row numbers', () => {
    render(<SpreadsheetView {...makeProps()} />);
    expect(screen.getByText('1')).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
  });

  it('shows locked indicator', () => {
    render(<SpreadsheetView {...makeProps()} />);
    // person-1 is locked
    expect(screen.getByText('🔒')).toBeInTheDocument();
  });

  it('shows status bar with row count', () => {
    render(<SpreadsheetView {...makeProps()} />);
    expect(screen.getByText(/3 of 3 rows/)).toBeInTheDocument();
  });

  it('filters out dimmed items when search is active', () => {
    const props = makeProps({
      searchOpen: true,
      dimmedIds: new Set(['evt-2']),
    });
    render(<SpreadsheetView {...props} />);
    expect(screen.getByText('Exodus')).toBeInTheDocument();
    expect(screen.queryByText('Sinai')).not.toBeInTheDocument();
  });

  it('shows selected count in status bar', () => {
    const props = makeProps({
      selection: { nodeIds: ['evt-1', 'evt-2'], edgeIds: [] },
    });
    render(<SpreadsheetView {...props} />);
    expect(screen.getByText('2 selected')).toBeInTheDocument();
  });
});

// ─── Selection ───────────────────────────────────────────────────────────────

describe('SpreadsheetView selection', () => {
  it('clicking a row selects it', () => {
    const select = vi.fn();
    render(<SpreadsheetView {...makeProps({ select })} />);
    const row = screen.getByText('Exodus').closest('tr');
    fireEvent.click(row);
    expect(select).toHaveBeenCalledWith(['evt-1'], []);
  });

  it('ctrl+click toggles selection', () => {
    const toggleSelectNode = vi.fn();
    render(<SpreadsheetView {...makeProps({ toggleSelectNode })} />);
    const cell = screen.getByText('Moses');
    fireEvent.click(cell, { ctrlKey: true });
    expect(toggleSelectNode).toHaveBeenCalledWith('person-1');
  });

  it('edge tab: click selects edge', () => {
    const select = vi.fn();
    render(<SpreadsheetView {...makeProps({ select })} />);
    fireEvent.click(screen.getByText(/Edges \(2\)/));
    const row = screen.getByText('edge-1').closest('tr');
    fireEvent.click(row);
    expect(select).toHaveBeenCalledWith([], ['edge-1']);
  });
});

// ─── Sorting ─────────────────────────────────────────────────────────────────

describe('SpreadsheetView sorting', () => {
  it('clicking a header sorts ascending', () => {
    render(<SpreadsheetView {...makeProps()} />);
    const header = screen.getByText('Label');
    fireEvent.click(header);
    // After sort asc: Moses, Sinai, Exodus → wait, alphabetically: Exodus, Moses, Sinai
    // Actually: Exodus < Moses < Sinai
    const rows = screen.getAllByRole('row');
    // First data row should be Exodus (E < M < S)
    expect(rows[1]).toHaveTextContent('Exodus');
  });

  it('clicking again sorts descending', () => {
    render(<SpreadsheetView {...makeProps()} />);
    const header = screen.getByText('Label');
    fireEvent.click(header);
    fireEvent.click(header);
    const rows = screen.getAllByRole('row');
    // Desc: Sinai, Moses, Exodus
    expect(rows[1]).toHaveTextContent('Sinai');
  });

  it('third click removes sort', () => {
    render(<SpreadsheetView {...makeProps()} />);
    const header = screen.getByText('Label');
    fireEvent.click(header);
    fireEvent.click(header);
    fireEvent.click(header);
    // Back to original order: evt-1 (Exodus), person-1 (Moses), evt-2 (Sinai)
    const rows = screen.getAllByRole('row');
    expect(rows[1]).toHaveTextContent('Exodus');
  });

  it('shows sort indicator', () => {
    render(<SpreadsheetView {...makeProps()} />);
    fireEvent.click(screen.getByText('Label'));
    expect(screen.getByText('↑')).toBeInTheDocument();
  });
});

// ─── Inline Edit ─────────────────────────────────────────────────────────────

describe('SpreadsheetView inline edit', () => {
  it('double-click opens edit input', () => {
    render(<SpreadsheetView {...makeProps()} />);
    const cell = screen.getByText('Exodus');
    fireEvent.doubleClick(cell);
    expect(screen.getByDisplayValue('Exodus')).toBeInTheDocument();
  });

  it('Enter commits edit via dispatch', () => {
    const dispatch = vi.fn();
    render(<SpreadsheetView {...makeProps({ dispatch })} />);
    const cell = screen.getByText('Exodus');
    fireEvent.doubleClick(cell);
    const input = screen.getByDisplayValue('Exodus');
    fireEvent.change(input, { target: { value: 'Exodus of Egypt' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(dispatch).toHaveBeenCalledWith({
      type: 'node.update',
      id: 'evt-1',
      fields: 'label',
      value: 'Exodus of Egypt',
    });
  });

  it('Escape cancels edit', () => {
    const dispatch = vi.fn();
    render(<SpreadsheetView {...makeProps({ dispatch })} />);
    const cell = screen.getByText('Exodus');
    fireEvent.doubleClick(cell);
    const input = screen.getByDisplayValue('Exodus');
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(dispatch).not.toHaveBeenCalled();
    expect(screen.getByText('Exodus')).toBeInTheDocument();
  });

  it('does not open edit on locked row', () => {
    const dispatch = vi.fn();
    render(<SpreadsheetView {...makeProps({ dispatch })} />);
    const cell = screen.getByText('Moses');
    fireEvent.doubleClick(cell);
    expect(dispatch).not.toHaveBeenCalled();
    // No input should appear for Moses
    expect(screen.queryByDisplayValue('Moses')).not.toBeInTheDocument();
  });

  it('does not open edit on non-editable column (id)', () => {
    const dispatch = vi.fn();
    render(<SpreadsheetView {...makeProps({ dispatch })} />);
    const cell = screen.getByText('evt-1');
    fireEvent.doubleClick(cell);
    expect(dispatch).not.toHaveBeenCalled();
  });
});

// ─── CSV Export ──────────────────────────────────────────────────────────────
describe('SpreadsheetView CSV export', () => {
    it('calls downloadCsv on export click', () => {
        if (!URL.createObjectURL) URL.createObjectURL = vi.fn(() => 'blob:mock');
        if (!URL.revokeObjectURL) URL.revokeObjectURL = vi.fn();

        const createSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock');
        const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
        const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

        render(<SpreadsheetView {...makeProps()} />);
        fireEvent.click(screen.getByTitle('Export visible rows as CSV'));

        expect(createSpy).toHaveBeenCalled();
        expect(clickSpy).toHaveBeenCalled();

        createSpy.mockRestore();
        revokeSpy.mockRestore();
        clickSpy.mockRestore();
    });
});

// ─── Virtualization ──────────────────────────────────────────────────────────

describe('SpreadsheetView virtualization', () => {
  it('renders only visible rows for large dataset', () => {
    const manyNodes = Array.from({ length: 100 }, (_, i) => ({
      id: `evt-${i + 1}`,
      label: `Event ${i + 1}`,
      kind: 'event',
      confidence: 'exact',
      locked: false,
    }));
    const doc = { ...mockDoc, nodes: manyNodes };
    render(<SpreadsheetView {...makeProps({ doc })} />);
    // Should NOT render all 100 rows
    const rows = screen.getAllByRole('row');
    // Header + visible slice (much less than 101)
    expect(rows.length).toBeLessThan(50);
    // Status bar shows total
    expect(screen.getByText(/of 100 rows/)).toBeInTheDocument();
  });
});
