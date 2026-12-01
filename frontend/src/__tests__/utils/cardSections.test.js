import { describe, it, expect } from 'vitest';
import { getCardSections } from '../../utils/cardSections.js';

const baseNode = {
    id: 'evt-1',
    kind: 'event',
    label: 'Exodus',
    time: {
        anchor: 'Year 430 of sojourn',
        derived: { start: -1446, end: -1446, chronology: 'thiele' },
        confidence: 'approximate',
    },
};

describe('getCardSections', () => {
    it('returns empty array for a bare node', () => {
        const sections = getCardSections({ id: 'x', kind: 'event', label: 'X' });
        expect(sections).toEqual([]);
    });

    it('includes Time section when time is present', () => {
        const sections = getCardSections(baseNode);
        const time = sections.find((s) => s.title === 'Time');
        expect(time).toBeDefined();
        expect(time.fields.some((f) => f.label === 'Anchor')).toBe(true);
        expect(time.fields.some((f) => f.label === 'Derived')).toBe(true);
    });

    it('omits Time section when no time', () => {
        const sections = getCardSections({ id: 'x', kind: 'event', label: 'X' });
        expect(sections.find((s) => s.title === 'Time')).toBeUndefined();
    });

    it('includes Derivation section with numbered steps', () => {
        const node = {
            ...baseNode,
            time: {
                ...baseNode.time,
                derivation: { steps: ['Step A', 'Step B'], sources: ['Gen 15:13'] },
            },
        };
        const sections = getCardSections(node);
        const deriv = sections.find((s) => s.title === 'Derivation');
        expect(deriv).toBeDefined();
        expect(deriv.fields[0]).toEqual({ label: '1.', value: 'Step A' });
        expect(deriv.fields[1]).toEqual({ label: '2.', value: 'Step B' });
        expect(deriv.fields[2]).toEqual({ label: 'Sources', value: 'Gen 15:13' });
    });

    it('includes person-specific fields', () => {
        const node = { id: 'p-1', kind: 'person', label: 'Moses', roles: ['prophet', 'judge'], group: 'Israel' };
        const sections = getCardSections(node);
        const person = sections.find((s) => s.title === 'Person');
        expect(person).toBeDefined();
        expect(person.fields).toContainEqual({ label: 'Roles', value: 'prophet, judge' });
        expect(person.fields).toContainEqual({ label: 'Group', value: 'Israel' });
    });

    it('includes covenant-specific fields', () => {
        const node = {
            id: 'c-1', kind: 'covenant', label: 'Abrahamic Covenant',
            terms: { promise: 'Land', condition: 'Faith', sign: 'Circumcision' },
            status: 'active',
        };
        const sections = getCardSections(node);
        const cov = sections.find((s) => s.title === 'Covenant');
        expect(cov).toBeDefined();
        expect(cov.fields).toContainEqual({ label: 'Promise', value: 'Land' });
        expect(cov.fields).toContainEqual({ label: 'Status', value: 'active' });
    });

    it('includes Connections section with edges', () => {
        const node = { ...baseNode };
        const edges = [
            { id: 'e-1', from: 'evt-1', to: 'evt-2', kind: 'causes', confidence: 'certain' },
            { id: 'e-2', from: 'evt-3', to: 'evt-1', kind: 'precedes', confidence: 'probable' },
        ];
        const labelMap = new Map([['evt-2', 'Conquest'], ['evt-3', 'Plague of Firstborn']]);
        const sections = getCardSections(node, edges, labelMap);
        const conn = sections.find((s) => s.title === 'Connections');
        expect(conn).toBeDefined();
        expect(conn.fields[0]).toEqual({ label: '→ causes', value: 'Conquest (certain)' });
        expect(conn.fields[1]).toEqual({ label: '← precedes', value: 'Plague of Firstborn (probable)' });
    });

    it('includes Meta section with tags, source, confidence, note', () => {
        const node = {
            ...baseNode,
            tags: ['exodus', 'liberation'],
            source: ['Ex 12'],
            confidence: 'scriptural',
            note: 'Key event',
        };
        const sections = getCardSections(node);
        const meta = sections.find((s) => s.title === 'Meta');
        expect(meta).toBeDefined();
        expect(meta.fields).toContainEqual({ label: 'Tags', value: 'exodus, liberation' });
        expect(meta.fields).toContainEqual({ label: 'Source', value: 'Ex 12' });
        expect(meta.fields).toContainEqual({ label: 'Confidence', value: 'scriptural' });
        expect(meta.fields).toContainEqual({ label: 'Note', value: 'Key event' });
    });

    it('omits Meta section when all meta fields are absent', () => {
        const sections = getCardSections({ id: 'x', kind: 'event', label: 'X' });
        expect(sections.find((s) => s.title === 'Meta')).toBeUndefined();
    });

    it('includes alternatives in Time section', () => {
        const node = {
            ...baseNode,
            time: {
                ...baseNode.time,
                alternatives: [{ year: -1440, chronology: 'early', note: 'Low date' }],
            },
        };
        const sections = getCardSections(node);
        const time = sections.find((s) => s.title === 'Time');
        expect(time.fields.some((f) => f.label === 'Alternatives')).toBe(true);
    });

    it('includes span stated length', () => {
        const node = {
            id: 'sp-1', kind: 'span', label: 'Wilderness',
            time: { statedLength: 40, statedUnit: 'years', derived: { start: -1446, end: -1406 } },
        };
        const sections = getCardSections(node);
        const span = sections.find((s) => s.title === 'Span');
        expect(span).toBeDefined();
        expect(span.fields).toContainEqual({ label: 'Stated length', value: '40 years' });
    });
});
