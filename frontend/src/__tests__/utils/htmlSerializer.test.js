import { describe, it, expect } from 'vitest';
import { docToHtml } from '../../utils/htmlSerializer.js';

const doc = {
    meta: { title: 'Test <Timeline>', author: 'Jane & Joe', yearRange: [-2000, 0], defaultChronology: 'thiele' },
    nodes: [
        {
            id: 'evt-1', kind: 'event', label: 'Flood & "Deluge"',
            time: { derived: { start: -2900, end: -2900, chronology: 'ussher' }, confidence: 'disputed' },
            source: ['Gen 6-9'],
            note: 'Contains <script>alert("xss")</script>',
            image: 'https://example.com/flood.jpg',
        },
        { id: 'evt-2', kind: 'event', label: 'Tower', time: { derived: { start: -2100 } } },
    ],
    edges: [{ id: 'e-1', from: 'evt-1', to: 'evt-2', kind: 'precedes', confidence: 'certain' }],
    display: { tracks: [{ id: 't1', label: 'Major', color: '#ff0000' }] },
};

describe('docToHtml', () => {
    it('produces valid HTML structure', () => {
        const html = docToHtml(doc);
        expect(html).toContain('<!DOCTYPE html>');
        expect(html).toContain('<html lang="en">');
        expect(html).toContain('</html>');
    });

    it('includes CSP meta tag', () => {
        const html = docToHtml(doc);
        expect(html).toContain('Content-Security-Policy');
        expect(html).toContain("default-src 'none'");
    });

    it('escapes free-text (title, author, notes)', () => {
        const html = docToHtml(doc);
        expect(html).toContain('Test &lt;Timeline&gt;');
        expect(html).toContain('Jane &amp; Joe');
        expect(html).toContain('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
        // Raw script tag must NOT appear unescaped
        expect(html).not.toContain('<script>alert("xss")</script>');
    });

    it('includes SVG timeline', () => {
        const html = docToHtml(doc);
        expect(html).toContain('<svg');
        expect(html).toContain('xmlns="http://www.w3.org/2000/svg"');
    });

    it('includes all node cards', () => {
        const html = docToHtml(doc);
        expect(html).toContain('data-node-id="evt-1"');
        expect(html).toContain('data-node-id="evt-2"');
    });

    it('includes card content with sections', () => {
        const html = docToHtml(doc);
        expect(html).toContain('Flood &amp; &quot;Deluge&quot;');
        expect(html).toContain('Tower');
    });

    it('only includes safe image URLs', () => {
        const html = docToHtml(doc);
        expect(html).toContain('https://example.com/flood.jpg');
    });

    it('excludes unsafe image URLs', () => {
        const d = {
            ...doc,
            nodes: [{ ...doc.nodes[0], image: 'javascript:alert(1)' }],
        };
        const html = docToHtml(d);
        expect(html).not.toContain('javascript:alert(1)');
    });

    it('includes filter input script', () => {
        const html = docToHtml(doc);
        expect(html).toContain('Filter entries...');
    });

    it('includes track lanes in SVG', () => {
        const html = docToHtml(doc);
        expect(html).toContain('Major');
    });
});
