import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import TimelineSearchBar from '../components/TimelineSearchBar.jsx';

describe('TimelineSearchBar', () => {
    const defaultProps = {
        searchOpen: false,
        searchQuery: '',
        setSearchOpen: vi.fn(),
        setSearchQuery: vi.fn(),
        matchCount: null,
    };

    it('renders as icon button when closed', () => {
        render(<TimelineSearchBar {...defaultProps} />);
        expect(screen.getByTestId('search-toggle')).toBeDefined();
        expect(screen.queryByTestId('search-input')).toBeNull();
    });

    it('calls setSearchOpen(true) on click when closed', () => {
        render(<TimelineSearchBar {...defaultProps} />);
        fireEvent.click(screen.getByTestId('search-toggle'));
        expect(defaultProps.setSearchOpen).toHaveBeenCalledWith(true);
    });

    it('renders input when open', () => {
        render(<TimelineSearchBar {...defaultProps} searchOpen={true} />);
        expect(screen.getByTestId('search-input')).toBeDefined();
        expect(screen.queryByTestId('search-toggle')).toBeNull();
    });

    it('shows match count when provided', () => {
        render(<TimelineSearchBar {...defaultProps} searchOpen={true} matchCount={5} />);
        expect(screen.getByText('5')).toBeDefined();
    });

    it('does not show match count when null', () => {
        render(<TimelineSearchBar {...defaultProps} searchOpen={true} matchCount={null} />);
        expect(screen.queryByText('0')).toBeNull();
    });

    it('calls setSearchQuery after debounce on input', async () => {
        vi.useFakeTimers();
        render(<TimelineSearchBar {...defaultProps} searchOpen={true} />);
        const input = screen.getByTestId('search-input');
        fireEvent.change(input, { target: { value: 'exodus' } });
        // Not yet (debounce)
        expect(defaultProps.setSearchQuery).not.toHaveBeenCalled();
        act(() => { vi.advanceTimersByTime(250); });
        expect(defaultProps.setSearchQuery).toHaveBeenCalledWith('exodus');
        vi.useRealTimers();
    });

    it('clears query and closes on Esc', () => {
        render(<TimelineSearchBar {...defaultProps} searchOpen={true} searchQuery="test" />);
        const input = screen.getByTestId('search-input');
        fireEvent.keyDown(input, { key: 'Escape' });
        expect(defaultProps.setSearchQuery).toHaveBeenCalledWith('');
        expect(defaultProps.setSearchOpen).toHaveBeenCalledWith(false);
    });

    it('clears query and closes on X button click', () => {
        render(<TimelineSearchBar {...defaultProps} searchOpen={true} searchQuery="test" />);
        const closeBtn = screen.getByTitle('Close search (Esc)');
        fireEvent.click(closeBtn);
        expect(defaultProps.setSearchQuery).toHaveBeenCalledWith('');
        expect(defaultProps.setSearchOpen).toHaveBeenCalledWith(false);
    });
});
