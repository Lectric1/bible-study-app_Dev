import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import TimelineSwitcher from '../components/TimelineSwitcher.jsx';

const timelines = [
    { id: 'a', title: 'Old Testament', shared: false, _count: { nodes: 10, edges: 5 } },
{ id: 'b', title: 'New Testament', shared: true, _count: { nodes: 8, edges: 3 } },
];

const baseProps = {
    timelines,
    activeId: 'a',
    onSwitch: vi.fn(),
    onNew: vi.fn(),
    onImport: vi.fn(),
    onDelete: vi.fn(),
    recentIds: ['b'],
};

describe('TimelineSwitcher', () => {
    it('shows active timeline title', () => {
        render(<TimelineSwitcher {...baseProps} />);
        expect(screen.getByText('Old Testament')).toBeTruthy();
    });

    it('opens dropdown on click', () => {
        render(<TimelineSwitcher {...baseProps} />);
        fireEvent.click(screen.getByTitle('Switch timeline'));
        expect(screen.getAllByText('New Testament').length).toBeGreaterThanOrEqual(1);
        expect(screen.getByText('New timeline')).toBeTruthy();
    });

    it('calls onSwitch when clicking a timeline', () => {
        render(<TimelineSwitcher {...baseProps} />);
        fireEvent.click(screen.getByTitle('Switch timeline'));
        // Click the first "New Testament" (in the main list, not Recent)
        const matches = screen.getAllByText('New Testament');
        fireEvent.click(matches[0]);
        expect(baseProps.onSwitch).toHaveBeenCalledWith('b');
    });

    it('calls onNew', () => {
        render(<TimelineSwitcher {...baseProps} />);
        fireEvent.click(screen.getByTitle('Switch timeline'));
        fireEvent.click(screen.getByText('New timeline'));
        expect(baseProps.onNew).toHaveBeenCalled();
    });

    it('calls onDelete with timeline id', () => {
        render(<TimelineSwitcher {...baseProps} />);
        fireEvent.click(screen.getByTitle('Switch timeline'));
        // Second delete button = second timeline row (id 'b')
        const trashBtns = screen.getAllByTitle('Delete timeline');
        fireEvent.click(trashBtns[1]);
        expect(baseProps.onDelete).toHaveBeenCalledWith('b');
    });

    it('shows recent section', () => {
        render(<TimelineSwitcher {...baseProps} />);
        fireEvent.click(screen.getByTitle('Switch timeline'));
        expect(screen.getByText('Recent')).toBeTruthy();
    });
});
