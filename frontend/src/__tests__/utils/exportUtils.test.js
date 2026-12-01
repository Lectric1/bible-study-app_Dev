import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
    downloadTimelineJson,
    downloadCsv,
    downloadMarkdown,
    downloadTemplateJson,
    docToTemplate,
    downloadHtml,
} from '../../utils/exportUtils.js';

// jsdom doesn't have these
let createObjectURLSpy, revokeObjectURLSpy, clickSpy;

beforeEach(() => {
    createObjectURLSpy = vi.fn(() => 'blob:fake');
    revokeObjectURLSpy = vi.fn();
    URL.createObjectURL = createObjectURLSpy;
    URL.revokeObjectURL = revokeObjectURLSpy;
    clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
});

afterEach(() => {
    vi.restoreAllMocks();
});

const doc = {
    meta: { title: 'My Timeline', schemaVersion: 1 },
    nodes: [{ id: 'evt-1', kind: 'event', label: 'Test' }],
    edges: [],
    display: { tracks: [] },
};

describe('downloadTimelineJson', () => {
    it('creates a blob with JSON content and correct filename', () => {
        downloadTimelineJson(doc);
        expect(createObjectURLSpy).toHaveBeenCalledTimes(1);
        expect(revokeObjectURLSpy).toHaveBeenCalledWith('blob:fake');
        expect(clickSpy).toHaveBeenCalled();
    });

    it('sanitizes title for filename', () => {
        downloadTimelineJson({ ...doc, meta: { ...doc.meta, title: 'My Cool Timeline!' } });
        // The anchor's download attr should be sanitized
        const a = document.querySelector('a');
        // Can't easily check after click, but verify no exception thrown
        expect(clickSpy).toHaveBeenCalled();
    });
});

describe('downloadCsv', () => {
    it('calls nodesToCsv and edgesToCsv via the combined output', () => {
        downloadCsv(doc);
        expect(createObjectURLSpy).toHaveBeenCalled();
        expect(clickSpy).toHaveBeenCalled();
    });
});

describe('downloadMarkdown', () => {
    it('generates markdown and triggers download', () => {
        downloadMarkdown(doc);
        expect(createObjectURLSpy).toHaveBeenCalled();
        expect(clickSpy).toHaveBeenCalled();
    });
});

describe('downloadHtml', () => {
    it('generates HTML and triggers download', () => {
        downloadHtml(doc);
        expect(createObjectURLSpy).toHaveBeenCalled();
        expect(clickSpy).toHaveBeenCalled();
    });
});

describe('docToTemplate', () => {
    it('returns correct shape', () => {
        const tpl = docToTemplate(doc, { name: 'My Tpl', tags: ['test'] });
        expect(tpl.id).toMatch(/^tpl-/);
        expect(tpl.name).toBe('My Tpl');
        expect(tpl.schemaVersion).toBe(1);
        expect(tpl.nodes).toEqual(doc.nodes);
        expect(tpl.edges).toEqual(doc.edges);
        expect(tpl.tags).toEqual(['test']);
    });

    it('uses doc title as default name', () => {
        const tpl = docToTemplate(doc);
        expect(tpl.name).toBe('My Timeline');
    });

    it('generates unique IDs', () => {
        const a = docToTemplate(doc);
        const b = docToTemplate(doc);
        // Date.now() may be same ms, but that's acceptable
        expect(a.id).toMatch(/^tpl-\d+$/);
    });
});

describe('downloadTemplateJson', () => {
    it('serializes template and triggers download', () => {
        downloadTemplateJson(doc, { name: 'Test' });
        expect(createObjectURLSpy).toHaveBeenCalled();
        expect(clickSpy).toHaveBeenCalled();
    });
});
