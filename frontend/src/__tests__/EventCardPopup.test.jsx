import { describe, it, expect, vi } from 'vitest';
import EventCardPopup from '../components/EventCardPopup.jsx';
import { render, screen, fireEvent } from '@testing-library/react';

const node = {
    id: 'evt-1', kind: 'event', label: 'Exodus', subtype: 'Miracle',
    time: {
        anchor: 'Year 430',
        derived: { start: -1446, end: -1446, chronology: 'thiele' },
        confidence: 'approximate',
        derivation: { steps: ['Count from Gen 15:13'], sources: ['Gen 15:13'] },
    },
    tags: ['exodus'],
    source: ['Ex 12'],
    note: 'The great departure',
    image: 'https://example.com/exodus.jpg',
};

const edges = [
    { id: 'e-1', from: 'evt-1', to: 'evt-2', kind: 'causes', confidence: 'certain' },
];

const labelMap = new Map([['evt-2', 'Conquest']]);

const position = { x: 100, y: 200 };

const baseProps = {
    node, edges, nodeLabelMap: labelMap, position,
    onCardEnter: vi.fn(), onCardLeave: vi.fn(),
};

describe('EventCardPopup', () => {
    it('renders null when node is null', () => {
        const { container } = render(<EventCardPopup {...baseProps} node={null} />);
        expect(container.innerHTML).toBe('');
    });

    it('renders node label and kind', () => {
        render(<EventCardPopup {...baseProps} />);
        expect(screen.getByText('Exodus')).toBeDefined();
        expect(screen.getByText(/Event/)).toBeDefined();
    });

    it('renders subtype', () => {
        render(<EventCardPopup {...baseProps} />);
        expect(screen.getByText(/Miracle/)).toBeDefined();
    });

    it('renders Time section with anchor and derived', () => {
        render(<EventCardPopup {...baseProps} />);
        expect(screen.getByText('Time')).toBeDefined();
        expect(screen.getByText('Year 430')).toBeDefined();
        expect(screen.getByText(/-1446/)).toBeDefined();
    });

    it('renders Derivation section', () => {
        render(<EventCardPopup {...baseProps} />);
        expect(screen.getByText('Derivation')).toBeDefined();
        expect(screen.getByText('Count from Gen 15:13')).toBeDefined();
    });

    it('renders Connections section', () => {
        render(<EventCardPopup {...baseProps} />);
        expect(screen.getByText('Connections')).toBeDefined();
        expect(screen.getByText(/Conquest/)).toBeDefined();
    });

    it('renders Meta section with note', () => {
        render(<EventCardPopup {...baseProps} />);
        expect(screen.getByText('Meta')).toBeDefined();
        expect(screen.getByText('The great departure')).toBeDefined();
    });

    it('renders image when present', () => {
        const { container } = render(<EventCardPopup {...baseProps} />);
        const img = container.querySelector('img');
        expect(img).toBeDefined();
        expect(img.src).toContain('exodus.jpg');
    });

    it('omits image when absent', () => {
        const { container } = render(<EventCardPopup {...baseProps} node={{ ...node, image: undefined }} />);
        expect(container.querySelector('img')).toBeNull();
    });

    it('shows "No additional details" for bare node', () => {
        render(<EventCardPopup {...baseProps} node={{ id: 'x', kind: 'event', label: 'Bare' }} edges={[]} nodeLabelMap={new Map()} />);
        expect(screen.getByText('No additional details.')).toBeDefined();
    });

    it('positions card to the right by default', () => {
        const { container } = render(<EventCardPopup {...baseProps} />);
        const card = container.firstChild;
        expect(card.style.left).toBe('112px'); // 100 + 12
    });

    it('flips left when too close to right edge', () => {
        // window.innerWidth in jsdom is 1024 by default
        // position.x = 900, CARD_WIDTH = 288, OFFSET = 12 → 900+12+288 = 1200 > 1024
        const { container } = render(<EventCardPopup {...baseProps} position={{ x: 900, y: 200 }} />);
        const card = container.firstChild;
        // Should flip: 900 - 288 - 12 = 600
        expect(card.style.left).toBe('600px');
    });

    it('flips up when too close to bottom edge', () => {
        // window.innerHeight in jsdom is 768
        // position.y = 700, CARD_HEIGHT = 320 → 700+320 = 1020 > 768
        const { container } = render(<EventCardPopup {...baseProps} position={{ x: 100, y: 700 }} />);
        const card = container.firstChild;
        // Should flip: 700 - 320 - 8 = 372
        expect(card.style.top).toBe('372px');
    });

    it('calls onCardEnter on mouse enter', () => {
        const onCardEnter = vi.fn();
        const { container } = render(<EventCardPopup {...baseProps} onCardEnter={onCardEnter} />);
        const card = container.firstChild;
        fireEvent.mouseOver(card);
        expect(onCardEnter).toHaveBeenCalled();
    });

    it('calls onCardLeave on mouse leave', () => {
        const onCardLeave = vi.fn();
        const { container } = render(<EventCardPopup {...baseProps} onCardLeave={onCardLeave} />);
        const card = container.firstChild;
        fireEvent.mouseOut(card);
        expect(onCardLeave).toHaveBeenCalled();
    });
});
