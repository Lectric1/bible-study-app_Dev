// frontend/src/__tests__/components/ImportDialog.test.jsx
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import ImportDialog from '../components/ImportDialog.jsx';

const validFullDoc = {
  meta: { title: 'Test', schemaVersion: 1, version: 1, defaultChronology: 'thiele', yearRange: [-2000, 0] },
  nodes: [{ id: 'evt-1', kind: 'event', label: 'X' }],
  edges: [],
};

const validPartialDoc = {
  nodes: [{ id: 'evt-3', kind: 'event', label: 'New' }],
  edges: [],
};

function makeFile(content, name = 'test.json') {
  return new File([content], name, { type: 'application/json' });
}

function mockFileReader(text) {
  const mock = {
    readAsText: vi.fn((f) => {
      // Simulate async
      setTimeout(() => mock.onload({ target: { result: text } }), 0);
    }),
    onload: null,
  };
  return mock;
}

describe('ImportDialog', () => {
  let currentDoc;

  beforeEach(() => {
    currentDoc = {
      meta: { title: 'Current', schemaVersion: 1, version: 1, defaultChronology: 'thiele', yearRange: [-2000, 0] },
      nodes: [{ id: 'evt-1', kind: 'event', label: 'X' }],
      edges: [],
    };
  });

  it('renders title and drop zone', () => {
    render(<ImportDialog currentDoc={currentDoc} onImport={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByText('Import Timeline')).toBeTruthy();
    expect(screen.getByText(/Drop a \.json file/)).toBeTruthy();
  });

  it('calls onCancel on X click', () => {
    const onCancel = vi.fn();
    render(<ImportDialog currentDoc={currentDoc} onImport={vi.fn()} onCancel={onCancel} />);
    // Click the X button (first button in header)
    const buttons = screen.getAllByRole('button');
    fireEvent.click(buttons[0]);
    expect(onCancel).toHaveBeenCalled();
  });

  it('shows mode buttons for valid full doc', async () => {
    vi.spyOn(global, 'FileReader').mockImplementation(() => mockFileReader(JSON.stringify(validFullDoc)));

    const onImport = vi.fn();
    render(<ImportDialog currentDoc={currentDoc} onImport={onImport} onCancel={vi.fn()} />);

    // Simulate file selection
    const input = document.querySelector('input[type="file"]');
    await act(async () => {
      fireEvent.change(input, { target: { files: [makeFile(JSON.stringify(validFullDoc))] } });
    });

    // Wait for FileReader callback
    await act(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });

    expect(screen.getByText('New timeline')).toBeTruthy();
    expect(screen.getByText('Merge into current')).toBeTruthy();
    expect(screen.getByText('Replace')).toBeTruthy();
  });

  it('shows import button for partial doc', async () => {
    vi.spyOn(global, 'FileReader').mockImplementation(() => mockFileReader(JSON.stringify(validPartialDoc)));

    const onImport = vi.fn();
    render(<ImportDialog currentDoc={currentDoc} onImport={onImport} onCancel={vi.fn()} />);

    const input = document.querySelector('input[type="file"]');
    await act(async () => {
      fireEvent.change(input, { target: { files: [makeFile(JSON.stringify(validPartialDoc))] } });
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });

    expect(screen.getByText('Import nodes/edges')).toBeTruthy();
  });

  it('calls onImport with mode "new" when New timeline clicked', async () => {
    vi.spyOn(global, 'FileReader').mockImplementation(() => mockFileReader(JSON.stringify(validFullDoc)));

    const onImport = vi.fn();
    render(<ImportDialog currentDoc={currentDoc} onImport={onImport} onCancel={vi.fn()} />);

    const input = document.querySelector('input[type="file"]');
    await act(async () => {
      fireEvent.change(input, { target: { files: [makeFile(JSON.stringify(validFullDoc))] } });
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });

    fireEvent.click(screen.getByText('New timeline'));
    expect(onImport).toHaveBeenCalledWith(validFullDoc, 'new', []);
  });

  it('shows error for invalid JSON', async () => {
    vi.spyOn(global, 'FileReader').mockImplementation(() => mockFileReader('{bad'));

    render(<ImportDialog currentDoc={currentDoc} onImport={vi.fn()} onCancel={vi.fn()} />);

    const input = document.querySelector('input[type="file"]');
    await act(async () => {
      fireEvent.change(input, { target: { files: [makeFile('{bad')] } });
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });

    expect(screen.getByText(/JSON parse error/)).toBeTruthy();
  });
});
