import { describe, it, expect } from 'vitest';
import { docToMarkdown } from '../../utils/markdownSerializer.js';

const fixture = {
    meta: { title: 'Test Timeline', author: 'Jane', yearRange: [-2000, 0], defaultChronology: 'thiele' },
    nodes: [
        {
            id: 'evt-1', kind: 'event', label: 'Flood',
            time: { anchor: 'Gen 7', derived: { start: -2900, end: -2900, chronology: 'ussher' }, confidence: 'disputed' },
            source: ['Gen 6-9'],
        },
        {
            id: 'per-1', kind: 'person', label: 'Noah', roles: ['righteous man'], group: 'Antediluvian',
            time: { derived: { start: -3200, end: -2900 } },
        },
        {
            id: 'cov-1', kind: 'covenant', label: 'Noahic Covenant',
            terms: { promise: 'No more flood', sign: 'Rainbow' },
            status: 'active',
        },
        {
            id: 'plc-1', kind: 'place', label: 'Ararat', modernName: 'Mount Ararat', coords: [40.5, 44.3],
        },
    ],
    edges: [
        { id: 'e-1', from: 'evt-1', to: 'cov-1', kind: 'covenants', confidence: 'certain' },
        { id: 'e-2', from: 'per-1', to: 'evt-1', kind: 'part_of', confidence: 'certain' },
    ],
};

describe('docToMarkdown', () => {
    it('includes title and author', () => {
        const md = docToMarkdown(fixture);
        expect(md).toContain('# Test Timeline');
        expect(md).toContain('*Jane*');
    });

    it('includes year range and chronology', () => {
        const md = docToMarkdown(fixture);
        expect(md).toContain('**Range:** -2000 – 0');
        expect(md).toContain('**Chronology:** thiele');
    });

    it('groups nodes by kind with correct headings', () => {
        const md = docToMarkdown(fixture);
        expect(md).toContain('## Events');
        expect(md).toContain('## Persons');
        expect(md).toContain('## Covenants');
        expect(md).toContain('## Places');
    });

    it('formats time with anchor, derived, and confidence', () => {
        const md = docToMarkdown(fixture);
        expect(md).toContain('**Time:** Gen 7 (-2900 ussher) [disputed]');
    });

    it('includes covenant terms', () => {
        const md = docToMarkdown(fixture);
        expect(md).toContain('- Promise: No more flood');
        expect(md).toContain('- Sign: Rainbow');
        expect(md).toContain('- Status: active');
    });

    it('includes person roles and group', () => {
        const md = docToMarkdown(fixture);
        expect(md).toContain('**Roles:** righteous man');
        expect(md).toContain('**Group:** Antediluvian');
    });

    it('includes place modern name and coords', () => {
        const md = docToMarkdown(fixture);
        expect(md).toContain('**Modern name:** Mount Ararat');
        expect(md).toContain('**Coords:** 40.5, 44.3');
    });

    it('includes edges section with labels and confidence', () => {
        const md = docToMarkdown(fixture);
        expect(md).toContain('## Relationships');
        expect(md).toContain('**Flood** → covenants → **Noahic Covenant** *(certain)*');
        expect(md).toContain('**Noah** → part_of → **Flood** *(certain)*');
    });

    it('handles empty doc', () => {
        const md = docToMarkdown({ meta: { title: 'Empty' }, nodes: [], edges: [] });
        expect(md).toContain('# Empty');
        expect(md).not.toContain('## Events');
    });

    it('includes derivation steps when present', () => {
        const doc = {
            ...fixture,
            nodes: [{
                ...fixture.nodes[0],
                time: {
                    ...fixture.nodes[0].time,
                    derivation: { steps: ['Anchor at Gen 7', 'Count 120 years'], sources: ['Gen 7:11'] },
                },
            }],
        };
        const md = docToMarkdown(doc);
        expect(md).toContain('**Derivation:**');
        expect(md).toContain('1. Anchor at Gen 7');
        expect(md).toContain('2. Count 120 years');
        expect(md).toContain('Sources: Gen 7:11');
    });
});
