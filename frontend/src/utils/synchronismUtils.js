// frontend/src/utils/synchronismUtils.js
// Pure functions for the Synchronism Table view (Phase 15a).
// No React, no imports.

/**
 * Extract synchronism rows from a timeline document.
 *
 * A "synchronism row" represents one `synchronizes` edge between two
 * time-stamped nodes (typically kings), with computed overlap/gap.
 *
 * @param {object} doc - TimelineDoc ({ nodes, edges, ... })
 * @returns {Array<object>} Sorted rows (ascending by earliest start year).
 *   Each row:
 *   {
 *     edgeId: string,
 *     from: { id, label, kind, start, end, chronology, anchor },
 *     to:   { id, label, kind, start, end, chronology, anchor },
 *     overlap: number,  // years of overlap (0 if none)
 *     gap: number,      // years between ranges (0 if overlapping)
 *     confidence: string,
 *     source: string[],
 *     note: string | null,
 *   }
 */
export function extractSynchronisms(doc) {
    const { nodes = [], edges = [] } = doc;
    const nodeMap = new Map(nodes.map((n) => [n.id, n]));

    const rows = [];

    for (const edge of edges) {
        if (edge.kind !== 'synchronizes') continue;

        const fromNode = nodeMap.get(edge.from);
        const toNode = nodeMap.get(edge.to);
        if (!fromNode || !toNode) continue;

        const fromTime = getDerivedTime(fromNode);
        const toTime = getDerivedTime(toNode);
        // Both endpoints must have at least a derived start year
        if (fromTime == null || toTime == null) continue;

        const { overlap, gap } = computeOverlap(fromTime, toTime);

        rows.push({
            edgeId: edge.id,
            from: fromTime,
            to: toTime,
            overlap,
            gap,
            confidence: edge.confidence || 'probable',
            source: edge.source || [],
            note: edge.note || null,
        });
    }

    // Sort by earliest start year (ascending)
    rows.sort((a, b) => Math.min(a.from.start, a.to.start) - Math.min(b.from.start, b.to.start));

    return rows;
}

/**
 * Compute the overlap and gap between two derived time ranges.
 *
 * @param {{start: number, end: number}} a
 * @param {{start: number, end: number}} b
 * @returns {{overlap: number, gap: number}}
 *   - If ranges overlap: overlap > 0, gap = 0
 *   - If ranges are disjoint: overlap = 0, gap > 0
 *   - If ranges touch (a.end === b.start): overlap = 0, gap = 0
 */
export function computeOverlap(a, b) {
    const startMax = Math.max(a.start, b.start);
    const endMin = Math.min(a.end, b.end);
    const overlap = Math.max(0, endMin - startMax);

    let gap = 0;
    if (overlap === 0) {
        // Disjoint: gap is the distance between the ranges
        gap = Math.max(0, startMax - endMin);
    }

    return { overlap, gap };
}

/**
 * Extract the derived time range from a node.
 * If `end` is missing, treat as a point event (end = start).
 *
 * @param {object} node
 * @returns {{start: number, end: number, chronology: string, anchor: string, id: string, label: string, kind: string} | null}
 *   Returns null if the node has no usable derived start year.
 */
function getDerivedTime(node) {
    const derived = node.time?.derived;
    if (!derived || derived.start == null) return null;

    return {
        id: node.id,
        label: node.label,
        kind: node.kind,
        start: derived.start,
        end: derived.end != null ? derived.end : derived.start,
        chronology: derived.chronology || 'standard',
        anchor: node.time?.anchor || '',
    };
}

/**
 * Filter synchronism rows to only those where both endpoints are
 * `person` or `political` kind (the typical king/regent case).
 *
 * @param {Array} rows - Output of extractSynchronisms
 * @param {string[]} kinds - Allowed node kinds (default: ['person', 'political'])
 * @returns {Array} Filtered rows
 */
export function filterByKind(rows, kinds = ['person', 'political']) {
    const kindSet = new Set(kinds);
    return rows.filter((r) => kindSet.has(r.from.kind) && kindSet.has(r.to.kind));
}

/**
 * Get the column definitions for the Synchronism Table.
 * Used by the component to render headers and access cell values.
 */
export const SYNC_COLUMNS = [
    { key: 'year', label: 'Year', width: 70, accessor: (r) => Math.min(r.from.start, r.to.start) },
    { key: 'fromLabel', label: 'King A', width: 140, accessor: (r) => r.from.label },
    { key: 'fromRange', label: 'A Range', width: 100, accessor: (r) => `${r.from.start}–${r.from.end}` },
    { key: 'toLabel', label: 'King B', width: 140, accessor: (r) => r.to.label },
    { key: 'toRange', label: 'B Range', width: 100, accessor: (r) => `${r.to.start}–${r.to.end}` },
    { key: 'overlap', label: 'Overlap', width: 70, accessor: (r) => r.overlap || '—' },
    { key: 'gap', label: 'Gap', width: 60, accessor: (r) => r.gap || '—' },
    { key: 'confidence', label: 'Confidence', width: 90, accessor: (r) => r.confidence },
    { key: 'source', label: 'Source', width: 140, accessor: (r) => r.source.join('; ') || '—' },
];
