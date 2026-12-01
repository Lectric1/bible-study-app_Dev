// frontend/src/__tests__/components/ConflictDialog.test.jsx
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import ConflictDialog from '../components/ConflictDialog.jsx';

function makeConflict(overrides = {}) {
  return {
    type: 'node',
    id: 'evt-1',
    current: { id: 'evt-1', kind: 'event', label: 'Original' },
    incoming: { id: 'evt-1', kind: 'event', label: 'Changed' },
    hardConflict: false,
    fields: [
      { key: 'label', currentValue: 'Original', incomingValue: 'Changed', useIncoming: false },
    ],
    ...overrides,
  };
}

function makeHardConflict() {
  return {
    type: 'node',
    id: 'evt-1',
    current: { id: 'evt-1', kind: 'event', label: 'X' },
    incoming: { id: 'evt-1', kind: 'person', label: 'Y' },
    hardConflict: true,
    fields: [],
  };
}

describe('ConflictDialog', () => {
  it('renders title', () => {
    render(<ConflictDialog conflicts={[makeConflict()]} onResolve={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByText('Resolve Import Conflicts')).toBeTruthy();
  });

  it('shows field name and values', () => {
    render(<ConflictDialog conflicts={[makeConflict()]} onResolve={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByText('label')).toBeTruthy();
    expect(screen.getByText('Original')).toBeTruthy();
    expect(screen.getByText('Changed')).toBeTruthy();
  });

  it('toggles useIncoming on checkbox click', () => {
    const onResolve = vi.fn();
    render(<ConflictDialog conflicts={[makeConflict()]} onResolve={onResolve} onCancel={vi.fn()} />);
    const checkbox = screen.getByRole('checkbox');
    fireEvent.click(checkbox);
    fireEvent.click(screen.getByText('Apply & Import'));
    expect(onResolve).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({ fields: expect.arrayContaining([expect.objectContaining({ useIncoming: true })]) }),
      ])
    );
  });

  it('shows hard conflict warning', () => {
    render(<ConflictDialog conflicts={[makeHardConflict()]} onResolve={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByText('kind mismatch')).toBeTruthy();
  });

  it('disables Apply until hard conflict resolved', () => {
    render(<ConflictDialog conflicts={[makeHardConflict()]} onResolve={vi.fn()} onCancel={vi.fn()} />);
    const btn = screen.getByText('Apply & Import').closest('button');
    expect(btn.disabled).toBe(true);
  });

  it('enables Apply after hard conflict resolved', () => {
    render(<ConflictDialog conflicts={[makeHardConflict()]} onResolve={vi.fn()} onCancel={vi.fn()} />);
    const radios = screen.getAllByRole('radio');
    fireEvent.click(radios[1]); // "Use incoming"
    const btn = screen.getByText('Apply & Import').closest('button');
    expect(btn.disabled).toBe(false);
  });

  it('calls onCancel on cancel click', () => {
    const onCancel = vi.fn();
    render(<ConflictDialog conflicts={[makeConflict()]} onResolve={vi.fn()} onCancel={onCancel} />);
    fireEvent.click(screen.getByText('Cancel'));
    expect(onCancel).toHaveBeenCalled();
  });

  it('renders meta conflict title', () => {
    const metaConflict = {
      type: 'meta',
      id: 'meta',
      hardConflict: false,
      fields: [{ key: 'title', currentValue: 'A', incomingValue: 'B', useIncoming: false }],
    };
    render(<ConflictDialog conflicts={[metaConflict]} onResolve={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByText('Timeline Meta')).toBeTruthy();
  });
});
