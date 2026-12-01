import { describe, it, expect } from 'vitest';
import {
    parseFilterExpression,
    evaluateFilter,
    filterToString,
    clauseToString,
    FilterParseError,
} from '../../utils/filterParser.js';

// ─── parseFilterExpression ───────────────────────────────────────────────────

describe('parseFilterExpression', () => {
    it('parses a single clause with quoted string', () => {
        const { ast, error } = parseFilterExpression('kind == "person"');
        expect(error).toBeNull();
        expect(ast.clauses).toHaveLength(1);
        expect(ast.clauses[0]).toEqual({ field: 'kind', op: '==', value: 'person' });
    });

    it('parses a single clause with bare word value', () => {
        const { ast, error } = parseFilterExpression('kind == person');
        expect(error).toBeNull();
        expect(ast.clauses[0]).toEqual({ field: 'kind', op: '==', value: 'person' });
    });

    it('parses multiple clauses with AND', () => {
        const { ast, error } = parseFilterExpression(
            'kind == "person" AND confidence == "scriptural"'
        );
        expect(error).toBeNull();
        expect(ast.clauses).toHaveLength(2);
        expect(ast.clauses[0]).toEqual({ field: 'kind', op: '==', value: 'person' });
        expect(ast.clauses[1]).toEqual({ field: 'confidence', op: '==', value: 'scriptural' });
    });

    it('parses != operator', () => {
        const { ast, error } = parseFilterExpression('status != "fulfilled"');
        expect(error).toBeNull();
        expect(ast.clauses[0]).toEqual({ field: 'status', op: '!=', value: 'fulfilled' });
    });

    it('parses in operator with array', () => {
        const { ast, error } = parseFilterExpression('kind in ["event", "span"]');
        expect(error).toBeNull();
        expect(ast.clauses[0]).toEqual({ field: 'kind', op: 'in', value: ['event', 'span'] });
    });

    it('parses == with array value (shorthand for in)', () => {
        const { ast, error } = parseFilterExpression('kind == ["event", "span"]');
        expect(error).toBeNull();
        expect(ast.clauses[0]).toEqual({ field: 'kind', op: '==', value: ['event', 'span'] });
    });

    it('parses numeric value', () => {
        const { ast, error } = parseFilterExpression('subtype == 42');
        expect(error).toBeNull();
        expect(ast.clauses[0]).toEqual({ field: 'subtype', op: '==', value: 42 });
    });

    it('parses negative numeric value', () => {
        const { ast, error } = parseFilterExpression('subtype == -1000');
        expect(error).toBeNull();
        expect(ast.clauses[0]).toEqual({ field: 'subtype', op: '==', value: -1000 });
    });

    it('returns empty clauses for empty string', () => {
        const { ast, error } = parseFilterExpression('');
        expect(error).toBeNull();
        expect(ast.clauses).toHaveLength(0);
    });

    it('returns empty clauses for whitespace only', () => {
        const { ast, error } = parseFilterExpression('   ');
        expect(error).toBeNull();
        expect(ast.clauses).toHaveLength(0);
    });

    it('rejects eval()', () => {
        const { ast, error } = parseFilterExpression('eval("alert(1)")');
        expect(error).toBeInstanceOf(FilterParseError);
        expect(ast.clauses).toHaveLength(0);
    });

    it('rejects missing value', () => {
        const { ast, error } = parseFilterExpression('kind ==');
        expect(error).toBeInstanceOf(FilterParseError);
    });

    it('rejects triple equals', () => {
        const { ast, error } = parseFilterExpression('kind === "person"');
        expect(error).toBeInstanceOf(FilterParseError);
    });

    it('rejects unknown field', () => {
        const { ast, error } = parseFilterExpression('foo == "bar"');
        expect(error).toBeInstanceOf(FilterParseError);
    });

    it('rejects trailing garbage', () => {
        const { ast, error } = parseFilterExpression('kind == "person" AND');
        expect(error).toBeInstanceOf(FilterParseError);
    });

    it('rejects OR keyword (not in v1 grammar)', () => {
        const { ast, error } = parseFilterExpression('kind == "person" OR kind == "event"');
        expect(error).toBeInstanceOf(FilterParseError);
    });

    it('rejects NOT keyword (not in v1 grammar)', () => {
        const { ast, error } = parseFilterExpression('NOT kind == "person"');
        expect(error).toBeInstanceOf(FilterParseError);
    });

    it('rejects parentheses (not in v1 grammar)', () => {
        const { ast, error } = parseFilterExpression('(kind == "person")');
        expect(error).toBeInstanceOf(FilterParseError);
    });

    it('includes position in error message', () => {
        const { error } = parseFilterExpression('kind == "person" AND @');
        expect(error.position).toBeGreaterThan(0);
    });
});

// ─── evaluateFilter ──────────────────────────────────────────────────────────

describe('evaluateFilter', () => {
    const node = {
        id: 'n1',
        kind: 'person',
        label: 'Moses',
        group: 'israel',
        confidence: 'scriptural',
        subtype: 'patriarch',
        status: 'fulfilled',
        trajectory: 'stable',
    };

    it('returns true for empty AST', () => {
        expect(evaluateFilter({ clauses: [] }, node)).toBe(true);
    });

    it('returns true for null AST', () => {
        expect(evaluateFilter(null, node)).toBe(true);
    });

    it('matches == with string', () => {
        const ast = { clauses: [{ field: 'kind', op: '==', value: 'person' }] };
        expect(evaluateFilter(ast, node)).toBe(true);
    });

    it('fails == with wrong value', () => {
        const ast = { clauses: [{ field: 'kind', op: '==', value: 'event' }] };
        expect(evaluateFilter(ast, node)).toBe(false);
    });

    it('matches != with wrong value', () => {
        const ast = { clauses: [{ field: 'kind', op: '!=', value: 'event' }] };
        expect(evaluateFilter(ast, node)).toBe(true);
    });

    it('fails != with correct value', () => {
        const ast = { clauses: [{ field: 'kind', op: '!=', value: 'person' }] };
        expect(evaluateFilter(ast, node)).toBe(false);
    });

    it('matches in with array', () => {
        const ast = { clauses: [{ field: 'kind', op: 'in', value: ['event', 'person', 'span'] }] };
        expect(evaluateFilter(ast, node)).toBe(true);
    });

    it('fails in with non-member', () => {
        const ast = { clauses: [{ field: 'kind', op: 'in', value: ['event', 'span'] }] };
        expect(evaluateFilter(ast, node)).toBe(false);
    });

    it('matches == with array value (shorthand)', () => {
        const ast = { clauses: [{ field: 'kind', op: '==', value: ['event', 'person'] }] };
        expect(evaluateFilter(ast, node)).toBe(true);
    });

    it('AND logic: all must pass', () => {
        const ast = {
            clauses: [
                { field: 'kind', op: '==', value: 'person' },
                { field: 'confidence', op: '==', value: 'scriptural' },
            ],
        };
        expect(evaluateFilter(ast, node)).toBe(true);
    });

    it('AND logic: one fails → false', () => {
        const ast = {
            clauses: [
                { field: 'kind', op: '==', value: 'person' },
                { field: 'confidence', op: '==', value: 'traditional' },
            ],
        };
        expect(evaluateFilter(ast, node)).toBe(false);
    });

    it('field missing on node: == fails, != passes', () => {
        const noTrajectory = { ...node, trajectory: undefined };
        expect(evaluateFilter({ clauses: [{ field: 'trajectory', op: '==', value: 'stable' }] }, noTrajectory)).toBe(false);
        expect(evaluateFilter({ clauses: [{ field: 'trajectory', op: '!=', value: 'stable' }] }, noTrajectory)).toBe(true);
    });

    it('does not access __proto__ or constructor', () => {
        const ast = { clauses: [{ field: '__proto__', op: '==', value: 'x' }] };
        // getFieldValue returns undefined for unknown fields
        expect(evaluateFilter(ast, node)).toBe(false);
    });
});

// ─── filterToString / clauseToString ─────────────────────────────────────────

describe('filterToString', () => {
    it('serializes single clause', () => {
        expect(filterToString([{ field: 'kind', op: '==', value: 'person' }]))
            .toBe('kind == "person"');
    });

    it('serializes multiple clauses with AND', () => {
        expect(filterToString([
            { field: 'kind', op: '==', value: 'person' },
            { field: 'confidence', op: '==', value: 'scriptural' },
        ])).toBe('kind == "person" AND confidence == "scriptural"');
    });

    it('serializes array value', () => {
        expect(filterToString([{ field: 'kind', op: 'in', value: ['event', 'span'] }]))
            .toBe('kind in ["event", "span"]');
    });

    it('returns empty string for empty array', () => {
        expect(filterToString([])).toBe('');
    });
});

describe('clauseToString', () => {
    it('produces short chip text', () => {
        expect(clauseToString({ field: 'kind', op: '==', value: 'person' }))
            .toBe('kind == "person"');
    });

    it('handles array values without quotes around items', () => {
        expect(clauseToString({ field: 'kind', op: 'in', value: ['event', 'span'] }))
            .toBe('kind in [event, span]');
    });
});

// ─── Round-trip: parse → stringify → parse ───────────────────────────────────

describe('round-trip', () => {
    it('parse → stringify → parse produces same AST', () => {
        const original = 'kind == "person" AND confidence == "scriptural"';
        const { ast } = parseFilterExpression(original);
        const str = filterToString(ast.clauses);
        const { ast: ast2 } = parseFilterExpression(str);
        expect(ast2.clauses).toEqual(ast.clauses);
    });
});
