// frontend/src/utils/prophecyChainUtils.js
// Pure functions for the Prophecy Chain view (Phase 15c).
// No React, no imports.

const PROPHECY_EDGE_KINDS = new Set(['prophesies', 'fulfills', 'types']);

/**
 * Filter a doc to the prophecy-relevant subset.
 * Returns nodes and edges where at least one edge is a prophecy kind.
 *
 * @param {object} doc - TimelineDoc
 * @returns {{ nodes: Array, edges: Array, nodeIds: Set }}
 */
export function extractProphecySubgraph(doc) {
    const { edges = [] } = doc;
    const prophecyEdges = edges.filter((e) => PROPHECY_EDGE_KINDS.has(e.kind));
    const nodeIds = new Set();
    for (const e of prophecyEdges) {
        nodeIds.add(e.from);
        nodeIds.add(e.to);
    }
    const nodes = doc.nodes.filter((n) => nodeIds.has(n.id));
    return { nodes, edges: prophecyEdges, nodeIds };
}

/**
 * Topological sort (Kahn's algorithm) on a directed graph.
 * Returns null if a cycle is detected.
 *
 * @param {string[]} nodeIds - All node IDs in the subgraph
 * @param {Array} edges - Edges ({ from, to })
 * @returns {string[] | null} Topologically sorted IDs, or null on cycle
 */
export function topologicalSort(nodeIds, edges) {
    const inDegree = new Map(nodeIds.map((id) => [id, 0]));
    const adj = new Map(nodeIds.map((id) => [id, []]));

    for (const e of edges) {
        if (!adj.has(e.from) || !adj.has(e.to)) continue;
        adj.get(e.from).push(e.to);
        inDegree.set(e.to, inDegree.get(e.to) + 1);
    }

    const queue = nodeIds.filter((id) => inDegree.get(id) === 0);
    const result = [];

    while (queue.length) {
        const node = queue.shift();
        result.push(node);
        for (const neighbor of adj.get(node)) {
            inDegree.set(neighbor, inDegree.get(neighbor) - 1);
            if (inDegree.get(neighbor) === 0) queue.push(neighbor);
        }
    }

    if (result.length !== nodeIds.length) return null; // cycle
    return result;
}

/**
 * Detect the edge that closes a cycle (for breaking it).
 * Returns the edge with the lowest confidence (most speculative).
 *
 * @param {string[]} nodeIds
 * @param {Array} edges
 * @returns {object | null} The cycle-closing edge
 */
export function findCycleEdge(nodeIds, edges) {
    const inDegree = new Map(nodeIds.map((id) => [id, 0]));
    const adj = new Map(nodeIds.map((id) => [id, []]));
    const edgeMap = new Map();

    for (const e of edges) {
        if (!adj.has(e.from) || !adj.has(e.to)) continue;
        adj.get(e.from).push(e.to);
        inDegree.set(e.to, inDegree.get(e.to) + 1);
        edgeMap.set(`${e.from}→${e.to}`, e);
    }

    const queue = nodeIds.filter((id) => inDegree.get(id) === 0);
    const visited = new Set();

    while (queue.length) {
        const node = queue.shift();
        visited.add(node);
        for (const neighbor of adj.get(node)) {
            inDegree.set(neighbor, inDegree.get(neighbor) - 1);
            if (inDegree.get(neighbor) === 0) queue.push(neighbor);
        }
    }

    // Nodes not visited are in cycles. Find the edge entering the first one.
    const cycleNodes = nodeIds.filter((id) => !visited.has(id));
    if (!cycleNodes.length) return null;

    // Find the edge with lowest confidence that enters a cycle node
    const confidenceRank = { certain: 0, probable: 1, traditional: 2, speculative: 3 };
    let worst = null;
    let worstRank = -1;
    for (const e of edges) {
        if (cycleNodes.includes(e.to)) {
            const rank = confidenceRank[e.confidence] ?? 1;
            if (rank > worstRank) {
                worstRank = rank;
                worst = e;
            }
        }
    }
    return worst;
}

/**
 * Assign layers (columns) for a Sugiyama-style layered layout.
 * Layer = longest path from any source node.
 *
 * @param {string[]} topoOrder - Topologically sorted node IDs
 * @param {Array} edges - Edges ({ from, to })
 * @returns {Map<string, number>} nodeId → layer index (0-based)
 */
export function assignLayers(topoOrder, edges) {
    const layer = new Map(topoOrder.map((id) => [id, 0]));
    const adj = new Map(topoOrder.map((id) => [id, []]));
    for (const e of edges) {
        if (adj.has(e.from)) adj.get(e.from).push(e.to);
    }

    // Forward pass: layer[v] = max(layer[u] + 1) for all u→v
    for (const u of topoOrder) {
        for (const v of adj.get(u)) {
            const candidate = layer.get(u) + 1;
            if (candidate > layer.get(v)) layer.set(v, candidate);
        }
    }

    return layer;
}

/**
 * Barycenter crossing reduction (one pass).
 * Sorts nodes within each layer by the average position of their neighbors
 * in the adjacent layer.
 *
 * @param {Map<string, number>} layer - nodeId → layer index
 * @param {Array} edges - Edges ({ from, to })
 * @param {number} maxLayer - Highest layer index
 * @returns {Map<string, number>} nodeId → position within its layer (0-based)
 */
export function reduceCrossings(layer, edges, maxLayer) {
    // Group nodes by layer
    const layers = new Map();
    for (const [id, l] of layer) {
        if (!layers.has(l)) layers.set(l, []);
        layers.get(l).push(id);
    }

    // Initial position: index within layer
    const pos = new Map();
    for (const [l, nodes] of layers) {
        nodes.forEach((id, i) => pos.set(id, i));
    }

    // Build adjacency for barycenter computation
    const downAdj = new Map(); // u → [v] (u in layer l, v in layer l+1)
    const upAdj = new Map();   // v → [u]
    for (const [id] of layer) {
        downAdj.set(id, []);
        upAdj.set(id, []);
    }
    for (const e of edges) {
        const lu = layer.get(e.from);
        const lv = layer.get(e.to);
        if (lu == null || lv == null) continue;
        if (lv === lu + 1) {
            downAdj.get(e.from).push(e.to);
            upAdj.get(e.to).push(e.from);
        }
    }

    // Sweep down
    for (let l = 1; l <= maxLayer; l++) {
        const nodes = layers.get(l) || [];
        const bary = nodes.map((id) => {
            const neighbors = upAdj.get(id);
            if (!neighbors.length) return pos.get(id);
            return neighbors.reduce((sum, n) => sum + pos.get(n), 0) / neighbors.length;
        });
        const sorted = nodes
            .map((id, i) => ({ id, bary: bary[i] }))
            .sort((a, b) => a.bary - b.bary);
        sorted.forEach((item, i) => pos.set(item.id, i));
    }

    // Sweep up
    for (let l = maxLayer - 1; l >= 0; l--) {
        const nodes = layers.get(l) || [];
        const bary = nodes.map((id) => {
            const neighbors = downAdj.get(id);
            if (!neighbors.length) return pos.get(id);
            return neighbors.reduce((sum, n) => sum + pos.get(n), 0) / neighbors.length;
        });
        const sorted = nodes
            .map((id, i) => ({ id, bary: bary[i] }))
            .sort((a, b) => a.bary - b.bary);
        sorted.forEach((item, i) => pos.set(item.id, i));
    }

    return pos;
}

/**
 * Compute the longest chain (path) in the prophecy DAG.
 *
 * @param {string[]} topoOrder
 * @param {Array} edges
 * @returns {number} Length of longest path (number of nodes)
 */
export function longestChain(topoOrder, edges) {
    const adj = new Map(topoOrder.map((id) => [id, []]));
    for (const e of edges) {
        if (adj.has(e.from)) adj.get(e.from).push(e.to);
    }
    const dist = new Map(topoOrder.map((id) => [id, 1]));
    let max = 0;
    for (const u of topoOrder) {
        for (const v of adj.get(u)) {
            const d = dist.get(u) + 1;
            if (d > dist.get(v)) dist.set(v, d);
        }
        if (dist.get(u) > max) max = dist.get(u);
    }
    return max;
}

/**
 * Full layout computation for the Prophecy Chain view.
 *
 * @param {object} doc - TimelineDoc
 * @returns {{
 *   nodes: Array,        // subset nodes
 *   edges: Array,        // prophecy edges (cycle broken if needed)
 *   layers: Map,         // nodeId → layer
 *   positions: Map,      // nodeId → position within layer
 *   maxLayer: number,
 *   hasCycle: boolean,
 *   cycleEdge: object|null,
 *   longestChain: number,
 * }}
 */
export function computeProphecyLayout(doc) {
    const { nodes, edges, nodeIds } = extractProphecySubgraph(doc);
    const ids = [...nodeIds];

    let topo = topologicalSort(ids, edges);
    let hasCycle = false;
    let cycleEdge = null;

    if (topo === null) {
        hasCycle = true;
        cycleEdge = findCycleEdge(ids, edges);
        if (cycleEdge) {
            // Remove the cycle-closing edge and re-sort
            const reduced = edges.filter((e) => e.id !== cycleEdge.id);
            topo = topologicalSort(ids, reduced);
            if (topo === null) topo = ids; // fallback: arbitrary order
        } else {
            topo = ids;
        }
    }

    const layers = assignLayers(topo, edges);
    let maxLayer = 0;
    for (const l of layers.values()) {
        if (l > maxLayer) maxLayer = l;
    }
    const positions = reduceCrossings(layers, edges, maxLayer);
    const chain = longestChain(topo, edges);

    return { nodes, edges, layers, positions, maxLayer, hasCycle, cycleEdge, longestChain: chain };
}
