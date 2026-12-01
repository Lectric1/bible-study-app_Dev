/**
 * filterParser.js
 * Restricted filter expression parser for timeline track filters.
 *
 * Grammar (v1):
 *   expression := clause (AND clause)*
 *   clause     := field OP value
 *   field      := "kind" | "group" | "confidence" | "status" | "trajectory" | "subtype"
 *   OP         := "==" | "!=" | "in"
 *   value      := string | number | [string, ...]
 *
 * No eval. No new Function. No sandbox. Pure string → AST.
 */

// ─── Tokenizer ───────────────────────────────────────────────────────────────

const FIELD_NAMES = new Set([
    'kind', 'group', 'confidence', 'status', 'trajectory', 'subtype',
]);

function tokenize(input) {
    const tokens = [];
    let i = 0;

    while (i < input.length) {
        const ch = input[i];

        // Skip whitespace
        if (/\s/.test(ch)) { i++; continue; }

        // Two-char operators
        if (input.slice(i, i + 2) === '==') {
            tokens.push({ type: 'OP', value: '==' });
            i += 2; continue;
        }
        if (input.slice(i, i + 2) === '!=') {
            tokens.push({ type: 'OP', value: '!=' });
            i += 2; continue;
        }

        // Single-char
        if (ch === '[') { tokens.push({ type: 'LBRACKET' }); i++; continue; }
        if (ch === ']') { tokens.push({ type: 'RBRACKET' }); i++; continue; }
        if (ch === ',') { tokens.push({ type: 'COMMA' }); i++; continue; }

        // Quoted string
        if (ch === '"' || ch === "'") {
            const quote = ch;
            let j = i + 1;
            while (j < input.length && input[j] !== quote) j++;
            if (j >= input.length) {
                throw new FilterParseError(`Unterminated string at position ${i}`, i);
            }
            tokens.push({ type: 'STRING', value: input.slice(i + 1, j) });
            i = j + 1;
            continue;
        }

        // Number (supports negative)
        if (/[0-9-]/.test(ch) && (ch !== '-' || (i + 1 < input.length && /[0-9]/.test(input[i + 1])))) {
            let j = i;
            if (input[j] === '-') j++;
            while (j < input.length && /[0-9.]/.test(input[j])) j++;
            const raw = input.slice(i, j);
            tokens.push({ type: 'NUMBER', value: Number(raw) });
            i = j;
            continue;
        }

        // Identifier (field name, AND keyword, or bare string value)
        if (/[a-zA-Z_]/.test(ch)) {
            let j = i;
            while (j < input.length && /[a-zA-Z0-9_-]/.test(input[j])) j++;
            const word = input.slice(i, j);
            if (word === 'AND') {
                tokens.push({ type: 'AND' });
            } else if (FIELD_NAMES.has(word)) {
                tokens.push({ type: 'FIELD', value: word });
            } else if (word === 'in') {
                tokens.push({ type: 'OP', value: 'in' });
            } else {
                tokens.push({ type: 'STRING', value: word });
            }
            i = j;
            continue;
        }

        throw new FilterParseError(`Unexpected character '${ch}' at position ${i}`, i);
    }

    return tokens;
}

// ─── Parse Error ─────────────────────────────────────────────────────────────

export class FilterParseError extends Error {
    constructor(message, position) {
        super(message);
        this.name = 'FilterParseError';
        this.position = position;
    }
}

// ─── Parser ──────────────────────────────────────────────────────────────────

function parse(tokens) {
    let pos = 0;

    function peek() { return tokens[pos]; }
    function next() { return tokens[pos++]; }
    function expect(type, value) {
        const t = next();
        if (!t || t.type !== type || (value != null && t.value !== value)) {
            throw new FilterParseError(
                `Expected ${type}${value ? ` '${value}'` : ''}, got ${t ? t.type : 'EOF'}`,
                pos
            );
        }
        return t;
    }

    function parseValue() {
        const t = peek();
        if (!t) throw new FilterParseError('Expected value, got EOF', pos);

        if (t.type === 'STRING') { next(); return t.value; }
        if (t.type === 'NUMBER') { next(); return t.value; }

        if (t.type === 'LBRACKET') {
            next(); // consume [
            const arr = [];
            while (peek() && peek().type !== 'RBRACKET') {
                arr.push(parseValue());
                if (peek()?.type === 'COMMA') next();
            }
            expect('RBRACKET');
            return arr;
        }

        throw new FilterParseError(
            `Expected value, got ${t.type} '${t.value || ''}'`, pos
        );
    }

    function parseClause() {
        const fieldToken = expect('FIELD');
        const opToken = expect('OP');
        const value = parseValue();
        return { field: fieldToken.value, op: opToken.value, value };
    }

    // Main: expression := clause (AND clause)*
    const clauses = [parseClause()];
    while (peek()?.type === 'AND') {
        next(); // consume AND
        clauses.push(parseClause());
    }

    if (pos < tokens.length) {
        throw new FilterParseError(
            `Unexpected token '${tokens[pos].value || tokens[pos].type}' after expression`, pos
        );
    }

    return { clauses };
}

// ─── Public API ──────────────────────────────────────────────────────────────

/**
 * Parse a filter expression string into an AST.
 * @param {string} str - e.g. 'kind == "person" AND confidence == "scriptural"'
 * @returns {{ ast: { clauses: Array<{field: string, op: string, value: any}> }, error?: FilterParseError }}
 */
export function parseFilterExpression(str) {
    if (!str || !str.trim()) {
        return { ast: { clauses: [] }, error: null };
    }
    try {
        const tokens = tokenize(str);
        if (!tokens.length) return { ast: { clauses: [] }, error: null };
        const ast = parse(tokens);
        return { ast, error: null };
    } catch (e) {
        if (e instanceof FilterParseError) {
            return { ast: { clauses: [] }, error: e };
        }
        return { ast: { clauses: [] }, error: new FilterParseError(e.message, 0) };
    }
}

/**
 * Evaluate a parsed filter AST against a node object.
 * Returns true if ALL clauses match (AND logic).
 * @param {{ clauses: Array<{field: string, op: string, value: any}> }} ast
 * @param {object} node - A Node object from the timeline doc
 * @returns {boolean}
 */
export function evaluateFilter(ast, node) {
    if (!ast || !ast.clauses.length) return true; // empty filter matches everything
    return ast.clauses.every((clause) => {
        const nodeValue = getFieldValue(node, clause.field);
        switch (clause.op) {
            case '==':
                if (Array.isArray(clause.value)) {
                    return clause.value.includes(nodeValue);
                }
                return nodeValue === clause.value;
            case '!=':
                if (Array.isArray(clause.value)) {
                    return !clause.value.includes(nodeValue);
                }
                return nodeValue !== clause.value;
            case 'in':
                if (Array.isArray(clause.value)) {
                    return clause.value.includes(nodeValue);
                }
                return nodeValue === clause.value;
            default:
                return false;
        }
    });
}

/**
 * Read a field value from a node. Handles both top-level and nested fields.
 * @param {object} node
 * @param {string} field - "kind" | "group" | "confidence" | "status" | "trajectory" | "subtype"
 * @returns {any}
 */
function getFieldValue(node, field) {
    switch (field) {
        case 'kind': return node.kind;
        case 'group': return node.group;
        case 'confidence': return node.confidence;
        case 'status': return node.status;
        case 'trajectory': return node.trajectory;
        case 'subtype': return node.subtype;
        default: return undefined;
    }
}

/**
 * Serialize filter clauses back to a canonical string (for chip display).
 * @param {Array<{field: string, op: string, value: any}>} clauses
 * @returns {string}
 */
export function filterToString(clauses) {
    if (!clauses || !clauses.length) return '';
    return clauses
        .map((c) => {
            const val = Array.isArray(c.value)
                ? `[${c.value.map((v) => JSON.stringify(v)).join(', ')}]`
                : typeof c.value === 'string'
                    ? JSON.stringify(c.value)
                    : String(c.value);
            return `${c.field} ${c.op} ${val}`;
        })
        .join(' AND ');
}

/**
 * Serialize a single clause for chip display (shorter).
 * @param {{field: string, op: string, value: any}} clause
 * @returns {string} e.g. 'kind == "person"'
 */
export function clauseToString(clause) {
    const val = Array.isArray(clause.value)
        ? `[${clause.value.join(', ')}]`
        : typeof clause.value === 'string'
            ? `"${clause.value}"`
            : String(clause.value);
    return `${clause.field} ${clause.op} ${val}`;
}
