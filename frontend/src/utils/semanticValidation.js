// ─── Semantic Validation (Layer 2) ──────────────────────────────────────────
// Pure functions. No React, no side effects.
// Each rule returns an array of warning objects.
// Warning shape: { nodeId?, edgeId?, rule, message, severity }
//   severity: 'warning' | 'info'

const TOLERANCE_YEARS = 1;
const TOLERANCE_MONTHS = 1;

function getRange(node) {
    const t = node?.time?.derived;
    if (t?.start == null) return null;
    return { start: t.start, end: t.end != null ? t.end : t.start };
}

// ─── Rule: contains ─────────────────────────────────────────────────────────
// Parent's range must fully enclose child's range.

function checkContainment(doc) {
    const warnings = [];
    const nodeMap = new Map(doc.nodes.map((n) => [n.id, n]));

    for (const edge of doc.edges) {
        if (edge.kind !== 'contains') continue;
        const parent = nodeMap.get(edge.from);
        const child = nodeMap.get(edge.to);
        if (!parent || !child) continue;

        const pRange = getRange(parent);
        const cRange = getRange(child);
        if (!pRange || !cRange) continue;

        if (pRange.start > cRange.start || pRange.end < cRange.end) {
            warnings.push({
                edgeId: edge.id,
                nodeId: parent.id,
                rule: 'contains',
                message: `"${parent.label}" does not fully enclose "${child.label}" (parent: ${pRange.start}–${pRange.end}, child: ${cRange.start}–${cRange.end}).`,
                severity: 'warning',
            });
        }
    }
    return warnings;
}

// ─── Rule: succeeds ─────────────────────────────────────────────────────────
// Successor (to) must start at or after predecessor (from) ends.

function checkSuccession(doc) {
    const warnings = [];
    const nodeMap = new Map(doc.nodes.map((n) => [n.id, n]));

    for (const edge of doc.edges) {
        if (edge.kind !== 'succeeds') continue;
        const pred = nodeMap.get(edge.from);
        const succ = nodeMap.get(edge.to);
        if (!pred || !succ) continue;

        const pRange = getRange(pred);
        const sRange = getRange(succ);
        if (!pRange || !sRange) continue;

        if (sRange.start < pRange.end) {
            warnings.push({
                edgeId: edge.id,
                nodeId: succ.id,
                rule: 'succeeds',
                message: `"${succ.label}" starts at ${sRange.start}, before "${pred.label}" ends at ${pRange.end}.`,
                severity: 'warning',
            });
        }
    }
    return warnings;
}

// ─── Rule: synchronizes ─────────────────────────────────────────────────────
// The two nodes' derived ranges must overlap (gap must be 0).

function checkSynchronism(doc) {
    const warnings = [];
    const nodeMap = new Map(doc.nodes.map((n) => [n.id, n]));

    for (const edge of doc.edges) {
        if (edge.kind !== 'synchronizes') continue;
        const a = nodeMap.get(edge.from);
        const b = nodeMap.get(edge.to);
        if (!a || !b) continue;

        const aRange = getRange(a);
        const bRange = getRange(b);
        if (!aRange || !bRange) continue;

        const overlapStart = Math.max(aRange.start, bRange.start);
        const overlapEnd = Math.min(aRange.end, bRange.end);

        if (overlapStart > overlapEnd) {
            const gap = overlapStart - overlapEnd;
            warnings.push({
                edgeId: edge.id,
                nodeId: a.id,
                rule: 'synchronizes',
                message: `"${a.label}" and "${b.label}" do not overlap (gap: ${gap} yr).`,
                severity: 'warning',
            });
        }
    }
    return warnings;
}

// ─── Rule: precedes ─────────────────────────────────────────────────────────
// "from" node's end must be at or before "to" node's start.

function checkPrecedes(doc) {
    const warnings = [];
    const nodeMap = new Map(doc.nodes.map((n) => [n.id, n]));

    for (const edge of doc.edges) {
        if (edge.kind !== 'precedes') continue;
        const from = nodeMap.get(edge.from);
        const to = nodeMap.get(edge.to);
        if (!from || !to) continue;

        const fRange = getRange(from);
        const tRange = getRange(to);
        if (!fRange || !tRange) continue;

        if (fRange.end > tRange.start) {
            warnings.push({
                edgeId: edge.id,
                nodeId: from.id,
                rule: 'precedes',
                message: `"${from.label}" ends at ${fRange.end}, after "${to.label}" starts at ${tRange.start}.`,
                severity: 'warning',
            });
        }
    }
    return warnings;
}

// ─── Rule: causes ───────────────────────────────────────────────────────────
// "from" node must be time-earlier than "to" node.

function checkCausality(doc) {
    const warnings = [];
    const nodeMap = new Map(doc.nodes.map((n) => [n.id, n]));

    for (const edge of doc.edges) {
        if (edge.kind !== 'causes') continue;
        const from = nodeMap.get(edge.from);
        const to = nodeMap.get(edge.to);
        if (!from || !to) continue;

        const fRange = getRange(from);
        const tRange = getRange(to);
        if (!fRange || !tRange) continue;

        if (fRange.start >= tRange.start) {
            warnings.push({
                edgeId: edge.id,
                nodeId: from.id,
                rule: 'causes',
                message: `"${from.label}" (start ${fRange.start}) is not earlier than "${to.label}" (start ${tRange.start}).`,
                severity: 'warning',
            });
        }
    }
    return warnings;
}

// ─── Rule: span consistency ─────────────────────────────────────────────────
// A span's statedLength should ≈ (end − start) within tolerance.

function checkSpanConsistency(doc) {
    const warnings = [];

    for (const node of doc.nodes) {
        if (node.kind !== 'span') continue;
        const t = node.time;
        if (!t?.statedLength || t.statedLength <= 0) continue;

        const range = getRange(node);
        if (!range) continue;

        const computed = range.end - range.start;
        const unit = t.statedUnit || 'years';
        const tolerance = unit === 'months' ? TOLERANCE_MONTHS : TOLERANCE_YEARS;

        if (Math.abs(t.statedLength - computed) > tolerance) {
            warnings.push({
                nodeId: node.id,
                rule: 'span-consistency',
                message: `"${node.label}": stated length ${t.statedLength} ${unit} ≠ computed ${computed} ${unit} (diff: ${Math.abs(t.statedLength - computed)}).`,
                severity: 'warning',
            });
        }
    }
    return warnings;
}

// ─── Rule: orphan (informational) ───────────────────────────────────────────
// Nodes with no edges and no time are flagged.

function checkOrphans(doc) {
    const warnings = [];
    const connectedIds = new Set();
    for (const edge of doc.edges) {
        connectedIds.add(edge.from);
        connectedIds.add(edge.to);
    }

    for (const node of doc.nodes) {
        if (connectedIds.has(node.id)) continue;
        if (node.time?.derived?.start != null) continue;
        warnings.push({
            nodeId: node.id,
            rule: 'orphan',
            message: `"${node.label}" has no edges and no time.`,
            severity: 'info',
        });
    }
    return warnings;
}

// ─── Main entry point ───────────────────────────────────────────────────────

export function validateDocument(doc) {
    if (!doc?.nodes?.length) return [];
    return [
        ...checkContainment(doc),
        ...checkSuccession(doc),
        ...checkSynchronism(doc),
        ...checkPrecedes(doc),
        ...checkCausality(doc),
        ...checkSpanConsistency(doc),
        ...checkOrphans(doc),
    ];
}
