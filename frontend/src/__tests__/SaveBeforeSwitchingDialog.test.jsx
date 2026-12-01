import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import SaveBeforeSwitchingDialog from '../components/SaveBeforeSwitchingDialog.jsx';

describe('SaveBeforeSwitchingDialog', () => {
  it('has three buttons', () => {
    render(<SaveBeforeSwitchingDialog onSaveAndSwitch={vi.fn()} onDiscard={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByRole('button', { name: /Save & Switch/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Discard' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeTruthy();
  });

  it('dispatches correct callbacks', () => {
    const onSaveAndSwitch = vi.fn();
    const onDiscard = vi.fn();
    const onCancel = vi.fn();
    render(<SaveBeforeSwitchingDialog onSaveAndSwitch={onSaveAndSwitch} onDiscard={onDiscard} onCancel={onCancel} />);
    fireEvent.click(screen.getByRole('button', { name: /Save & Switch/ }));
    expect(onSaveAndSwitch).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
    expect(onDiscard).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalled();
  });
});
