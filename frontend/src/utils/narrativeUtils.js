// frontend/src/utils/narrativeUtils.js
// Pure functions for the Narrative View (Phase 15b).
// No React, no imports.

/**
 * Sort nodes by displayOrder for narrative presentation.
 * Nodes with null/undefined displayOrder go to the end,
 * sorted by derived start year as a secondary key.
 *
 * @param {Array} nodes - Array of Node objects
 * @returns {Array} Sorted nodes (new array, original not mutated)
 */
export function sortByDisplayOrder(nodes) {
    return [...nodes].sort((a, b) => {
        const aOrder = a.displayOrder;
        const bOrder = b.displayOrder;

        // Both have displayOrder: sort by it
        if (aOrder != null && bOrder != null) return aOrder - bOrder;
        // One has displayOrder: it comes first
        if (aOrder != null) return -1;
        if (bOrder != null) return 1;
        // Neither: sort by derived start year (undated last)
        const aStart = a.time?.derived?.start;
        const bStart = b.time?.derived?.start;
        if (aStart == null && bStart == null) return 0;
        if (aStart == null) return 1;
        if (bStart == null) return -1;
        return aStart - bStart;
    });
}

/**
 * Compute gap labels between consecutive narrative items.
 * Returns an array of { gap: number|null, label: string|null }
 * one per item (first item always has gap=null, label=null).
 *
 * @param {Array} sortedNodes - Output of sortByDisplayOrder
 * @returns {Array} Gap info per item
 */
export function computeNarrativeGaps(sortedNodes) {
    const gaps = [];
    for (let i = 0; i < sortedNodes.length; i++) {
        if (i === 0) {
            gaps.push({ gap: null, label: null });
            continue;
        }
        const prevEnd = sortedNodes[i - 1].time?.derived?.end;
        const currStart = sortedNodes[i].time?.derived?.start;

        if (prevEnd == null || currStart == null) {
            gaps.push({ gap: null, label: null });
        } else {
            const gap = currStart - prevEnd;
            if (gap > 0) {
                gaps.push({ gap, label: `+${gap} yrs` });
            } else {
                gaps.push({ gap, label: null });
            }
        }
    }
    return gaps;
}

/**
 * Reassign displayOrder values after a drag-reorder.
 * Given the current ordered list of IDs and the new order,
 * returns an array of { id, path: 'displayOrder', value } patches.
 *
 * @param {string[]} oldOrder - Current order of node IDs
 * @param {string[]} newOrder - New order of node IDs (same items, different arrangement)
 * @returns {Array<{id: string, path: string, value: number}>} Patches to dispatch
 */
export function computeReorderPatches(oldOrder, newOrder) {
    const patches = [];
    for (let i = 0; i < newOrder.length; i++) {
        const id = newOrder[i];
        const oldIdx = oldOrder.indexOf(id);
        if (oldIdx !== i) {
            patches.push({ id, path: 'displayOrder', value: i + 1 });
        }
    }
    return patches;
}

/**
 * Get the ordered list of node IDs for the narrative view.
 *
 * @param {Array} nodes
 * @returns {string[]} IDs in display order
 */
export function getNarrativeOrder(nodes) {
    return sortByDisplayOrder(nodes).map((n) => n.id);
}
