import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import NewTimelineDialog from '../components/NewTimelineDialog.jsx';

describe('NewTimelineDialog', () => {
  it('submit disabled without title', () => {
    const onCreate = vi.fn();
    render(<NewTimelineDialog onCreate={onCreate} onCancel={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Create' })).toBeDisabled();
  });

  it('creates with correct payload', () => {
    const onCreate = vi.fn();
    render(<NewTimelineDialog onCreate={onCreate} onCancel={vi.fn()} />);
    fireEvent.change(screen.getByPlaceholderText(/Old Testament Chronology/), { target: { value: 'My Timeline' } });
    fireEvent.change(screen.getAllByRole('spinbutton')[0], { target: { value: '-1500' } });
    fireEvent.change(screen.getAllByRole('spinbutton')[1], { target: { value: '50' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));
    expect(onCreate).toHaveBeenCalledWith({
      title: 'My Timeline',
      yearRange: [-1500, 50],
      defaultChronology: 'thiele',
    });
  });

  it('calls onCancel on Cancel button', () => {
    const onCancel = vi.fn();
    render(<NewTimelineDialog onCreate={vi.fn()} onCancel={onCancel} />);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalled();
  });
});
