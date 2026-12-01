// frontend/src/utils/covenantMapUtils.js
// Pure functions for the Covenant Map view (Phase 15d).
// No React, no imports.

const COVENANT_STATUS_COLORS = {
    active: '#059669',
    fulfilled: '#2563eb',
    superseded: '#6b7280',
    awaiting: '#d97706',
};

export { COVENANT_STATUS_COLORS };

/**
 * Filter doc to covenant nodes + edges where at least one endpoint is a covenant.
 *
 * @param {object} doc - TimelineDoc
 * @returns {{ nodes: Array, edges: Array, covenants: Array, related: Array }}
 */
export function extractCovenantSubgraph(doc) {
    const { nodes = [], edges = [] } = doc;
    const covenants = nodes.filter((n) => n.kind === 'covenant');
    const covenantIds = new Set(covenants.map((n) => n.id));

    // Edges where at least one endpoint is a covenant
    const covenantEdges = edges.filter(
        (e) => covenantIds.has(e.from) || covenantIds.has(e.to)
    );

    // Related (non-covenant) nodes connected to covenants
    const relatedIds = new Set();
    for (const e of covenantEdges) {
        if (!covenantIds.has(e.from)) relatedIds.add(e.from);
        if (!covenantIds.has(e.to)) relatedIds.add(e.to);
    }
    const related = nodes.filter((n) => relatedIds.has(n.id));

    return { nodes: [...covenants, ...related], edges: covenantEdges, covenants, related };
}

/**
 * Compute radial layout for covenant nodes.
 * Covenants are placed on concentric rings:
 *   - Center: oldest covenant (earliest derived start)
 *   - Ring 1: covenants connected via `part_of` to center
 *   - Ring 2+: deeper `part_of` chains
 *
 * Within each ring, nodes are sorted by derived start year.
 *
 * @param {Array} covenants - Covenant nodes
 * @param {Array} edges - Edges (all, not just covenant edges)
 * @returns {Map<string, {x: number, y: number, ring: number}>}
 */
export function computeCovenantLayout(covenants, edges) {
    const positions = new Map();
    if (!covenants.length) return positions;

    // Sort by derived start (oldest first)
    const sorted = [...covenants].sort((a, b) => {
        const aStart = a.time?.derived?.start ?? Infinity;
        const bStart = b.time?.derived?.start ?? Infinity;
        return aStart - bStart;
    });

    // Build part_of hierarchy: child → parent (child is part_of parent)
    const partOfChildren = new Map(); // parentCovenantId → [childCovenantIds]
    for (const e of edges) {
        if (e.kind !== 'part_of') continue;
        // "child part_of parent" means e.from is child, e.to is parent
        if (!partOfChildren.has(e.to)) partOfChildren.set(e.to, []);
        partOfChildren.get(e.to).push(e.from);
    }

    // Assign rings via BFS from the oldest covenant (root)
    const rootId = sorted[0].id;
    const ring = new Map();
    ring.set(rootId, 0);
    const queue = [rootId];

    while (queue.length) {
        const current = queue.shift();
        const currentRing = ring.get(current);
        const children = partOfChildren.get(current) || [];
        for (const child of children) {
            if (!ring.has(child)) {
                ring.set(child, currentRing + 1);
                queue.push(child);
            }
        }
    }

    // Any covenants not reached (no part_of chain to root) go on ring 1
    for (const c of covenants) {
        if (!ring.has(c.id)) ring.set(c.id, 1);
    }

    // Group by ring
    const rings = new Map();
    for (const c of covenants) {
        const r = ring.get(c.id);
        if (!rings.has(r)) rings.set(r, []);
        rings.get(r).push(c);
    }

    // Sort within each ring by start year
    for (const [, nodes] of rings) {
        nodes.sort((a, b) => (a.time?.derived?.start ?? Infinity) - (b.time?.derived?.start ?? Infinity));
    }

    // Assign positions
    const RING_GAP = 120;
    const CENTER = 0;

    for (const [r, nodes] of rings) {
        if (r === 0) {
            positions.set(nodes[0].id, { x: CENTER, y: CENTER, ring: 0 });
            continue;
        }
        const radius = r * RING_GAP;
        const angleStep = (2 * Math.PI) / nodes.length;
        const startAngle = -Math.PI / 2; // top
        nodes.forEach((node, i) => {
            const angle = startAngle + i * angleStep;
            positions.set(node.id, {
                x: CENTER + radius * Math.cos(angle),
                y: CENTER + radius * Math.sin(angle),
                ring: r,
            });
        });
    }

    return positions;
}

/**
 * Get the status color for a covenant node.
 *
 * @param {object} node - Covenant node
 * @returns {string} Hex color
 */
export function covenantStatusColor(node) {
    return COVENANT_STATUS_COLORS[node.status] || COVENANT_STATUS_COLORS.active;
}

/**
 * Compute bounding box for the layout (for SVG viewBox).
 *
 * @param {Map} positions - nodeId → {x, y}
 * @param {number} padding
 * @returns {{width: number, height: number, minX: number, minY: number}}
 */
export function layoutBounds(positions, padding = 80) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const { x, y } of positions.values()) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
    }
    if (minX === Infinity) return { width: 400, height: 400, minX: -200, minY: -200 };
    return {
        width: maxX - minX + padding * 2,
        height: maxY - minY + padding * 2,
        minX: minX - padding,
        minY: minY - padding,
    };
}
