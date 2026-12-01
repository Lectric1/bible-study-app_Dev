import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import DeleteTimelineDialog from '../components/DeleteTimelineDialog.jsx';

const timeline = { id: 'x', title: 'My Timeline', _count: { nodes: 12, edges: 7 } };

describe('DeleteTimelineDialog', () => {
  it('shows node and edge counts', () => {
    render(<DeleteTimelineDialog timeline={timeline} referencingTimelines={[]} onConfirm={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByText(/12 nodes/)).toBeTruthy();
    expect(screen.getByText(/7 edges/)).toBeTruthy();
  });

  it('shows referencing timelines', () => {
    const refs = [{ id: 'y', title: 'Other Timeline' }];
    render(<DeleteTimelineDialog timeline={timeline} referencingTimelines={refs} onConfirm={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByText('Other Timeline')).toBeTruthy();
  });

  it('calls onConfirm', () => {
    const onConfirm = vi.fn();
    render(<DeleteTimelineDialog timeline={timeline} referencingTimelines={[]} onConfirm={onConfirm} onCancel={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(onConfirm).toHaveBeenCalled();
  });
});
