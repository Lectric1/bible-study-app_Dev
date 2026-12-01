import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import ExportMenu from '../components/ExportMenu.jsx';
import {
    downloadTimelineJson, downloadCsv, downloadMarkdown,
    downloadTemplateJson, downloadHtml,
} from '../utils/exportUtils.js';

// Mock the export functions
vi.mock('../utils/exportUtils.js', () => ({
    downloadTimelineJson: vi.fn(),
    downloadCsv: vi.fn(),
    downloadMarkdown: vi.fn(),
    downloadTemplateJson: vi.fn(),
    downloadHtml: vi.fn(),
}));

// Mock @react-pdf/renderer (not needed for basic tests)
vi.mock('@react-pdf/renderer', () => ({
    pdf: vi.fn(),
}));

const doc = {
    meta: { title: 'Test' },
    nodes: [{ id: 'evt-1', kind: 'event', label: 'Test Node' }],
    edges: [],
    display: { tracks: [] },
};

describe('ExportMenu', () => {
    it('renders the download button', () => {
        render(<ExportMenu doc={doc} view="editor" selectedNodeIds={[]} />);
        expect(screen.getByTitle('Export')).toBeDefined();
    });

    it('opens menu on click', () => {
        render(<ExportMenu doc={doc} view="editor" selectedNodeIds={[]} />);
        fireEvent.click(screen.getByTitle('Export'));
        expect(screen.getByText('Export')).toBeDefined();
        expect(screen.getByText('Timeline (.timeline.json)')).toBeDefined();
        expect(screen.getByText('CSV')).toBeDefined();
        expect(screen.getByText('Markdown')).toBeDefined();
        expect(screen.getByText('HTML (self-contained)')).toBeDefined();
        expect(screen.getByText('Timeline (PDF)')).toBeDefined();
        expect(screen.getByText('Template (.template.json)')).toBeDefined();
    });

    it('calls downloadTimelineJson when clicked', () => {
        render(<ExportMenu doc={doc} view="editor" selectedNodeIds={[]} />);
        fireEvent.click(screen.getByTitle('Export'));
        fireEvent.click(screen.getByText('Timeline (.timeline.json)'));
        expect(downloadTimelineJson).toHaveBeenCalledWith(doc);
    });

    it('calls downloadCsv when clicked', () => {
        render(<ExportMenu doc={doc} view="editor" selectedNodeIds={[]} />);
        fireEvent.click(screen.getByTitle('Export'));
        fireEvent.click(screen.getByText('CSV'));
        expect(downloadCsv).toHaveBeenCalledWith(doc);
    });

    it('calls downloadMarkdown when clicked', () => {
        render(<ExportMenu doc={doc} view="editor" selectedNodeIds={[]} />);
        fireEvent.click(screen.getByTitle('Export'));
        fireEvent.click(screen.getByText('Markdown'));
        expect(downloadMarkdown).toHaveBeenCalledWith(doc);
    });

    it('calls downloadHtml when clicked', () => {
        render(<ExportMenu doc={doc} view="editor" selectedNodeIds={[]} />);
        fireEvent.click(screen.getByTitle('Export'));
        fireEvent.click(screen.getByText('HTML (self-contained)'));
        expect(downloadHtml).toHaveBeenCalledWith(doc);
    });

    it('calls downloadTemplateJson when clicked', () => {
        render(<ExportMenu doc={doc} view="editor" selectedNodeIds={[]} />);
        fireEvent.click(screen.getByTitle('Export'));
        fireEvent.click(screen.getByText('Template (.template.json)'));
        expect(downloadTemplateJson).toHaveBeenCalledWith(doc);
    });

    it('hides Event Card (PDF) when no nodes selected', () => {
        render(<ExportMenu doc={doc} view="editor" selectedNodeIds={[]} />);
        fireEvent.click(screen.getByTitle('Export'));
        expect(screen.queryByText('Event Card (PDF)')).toBeNull();
    });

    it('shows Event Card (PDF) when exactly 1 node selected', () => {
        render(<ExportMenu doc={doc} view="editor" selectedNodeIds={['evt-1']} />);
        fireEvent.click(screen.getByTitle('Export'));
        expect(screen.getByText('Event Card (PDF)')).toBeDefined();
    });

    it('closes menu on outside click', () => {
        render(<ExportMenu doc={doc} view="editor" selectedNodeIds={[]} />);
        fireEvent.click(screen.getByTitle('Export'));
        expect(screen.getByText('Timeline (.timeline.json)')).toBeDefined();

        fireEvent.mouseDown(document.body);
        expect(screen.queryByText('Timeline (.timeline.json)')).toBeNull();
    });

    it('closes menu on X button click', () => {
        render(<ExportMenu doc={doc} view="editor" selectedNodeIds={[]} />);
        fireEvent.click(screen.getByTitle('Export'));
        // The X button is the only button inside the dropdown header (not a menu item)
        const dropdown = screen.getByText('Timeline (.timeline.json)').closest('.absolute');
        const closeBtn = dropdown.querySelector('button');
        fireEvent.click(closeBtn);
        expect(screen.queryByText('Timeline (.timeline.json)')).toBeNull();
    });
});
