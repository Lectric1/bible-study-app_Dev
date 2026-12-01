// frontend/src/utils/graphMetrics.js
// Pure functions for the Analysis view (Phase 15e).
// No React, no Cytoscape import (that's lazy in the component).

/**
 * Compute degree centrality (in, out, total) for each node.
 *
 * @param {Array} nodes - Node objects
 * @param {Array} edges - Edge objects ({ from, to })
 * @returns {Map<string, { in: number, out: number, total: number }>}
 */
export function degreeCentrality(nodes, edges) {
    const degree = new Map(nodes.map((n) => [n.id, { in: 0, out: 0, total: 0 }]));
    for (const e of edges) {
        if (degree.has(e.from)) {
            degree.get(e.from).out++;
            degree.get(e.from).total++;
        }
        if (degree.has(e.to)) {
            degree.get(e.to).in++;
            degree.get(e.to).total++;
        }
    }
    return degree;
}

/**
 * Compute betweenness centrality (Brandes' algorithm, directed).
 * O(V·E) — fine for <2000 nodes.
 *
 * @param {Array} nodes
 * @param {Array} edges
 * @returns {Map<string, number>} nodeId → betweenness score
 */
export function betweennessCentrality(nodes, edges) {
    const n = nodes.length;
    const nodeIds = nodes.map((n) => n.id);
    const idToIdx = new Map(nodeIds.map((id, i) => [id, i]));
    const bc = new Array(n).fill(0);

    // Build adjacency
    const adj = new Array(n).fill(null).map(() => []);
    for (const e of edges) {
        const u = idToIdx.get(e.from);
        const v = idToIdx.get(e.to);
        if (u != null && v != null) adj[u].push(v);
    }

    // For each source s
    for (let s = 0; s < n; s++) {
        // BFS
        const S = [];
        const P = new Array(n).fill(null).map(() => []);
        const sigma = new Array(n).fill(0);
        const d = new Array(n).fill(-1);
        const queue = [s];
        d[s] = 0;
        sigma[s] = 1;

        while (queue.length) {
            const v = queue.shift();
            S.push(v);
            for (const w of adj[v]) {
                if (d[w] < 0) {
                    d[w] = d[v] + 1;
                    queue.push(w);
                }
                if (d[w] === d[v] + 1) {
                    sigma[w] += sigma[v];
                    P[w].push(v);
                }
            }
        }

        // Accumulation
        const delta = new Array(n).fill(0);
        while (S.length) {
            const w = S.pop();
            for (const v of P[w]) {
                delta[v] += (sigma[v] / sigma[w]) * (1 + delta[w]);
            }
            if (w !== s) bc[w] += delta[w];
        }
    }

    // Map back to node IDs
    const result = new Map();
    for (let i = 0; i < n; i++) {
        result.set(nodeIds[i], bc[i]);
    }
    return result;
}

/**
 * Find connected components (undirected projection).
 *
 * @param {Array} nodes
 * @param {Array} edges
 * @returns {Array<Array<string>>} Each inner array is a component (list of node IDs)
 */
export function connectedComponents(nodes, edges) {
    const visited = new Set();
    const components = [];
    // Undirected adjacency
    const adj = new Map(nodes.map((n) => [n.id, []]));
    for (const e of edges) {
        if (adj.has(e.from) && adj.has(e.to)) {
            adj.get(e.from).push(e.to);
            adj.get(e.to).push(e.from);
        }
    }

    for (const node of nodes) {
        if (visited.has(node.id)) continue;
        const component = [];
        const queue = [node.id];
        visited.add(node.id);
        while (queue.length) {
            const current = queue.shift();
            component.push(current);
            for (const neighbor of adj.get(current)) {
                if (!visited.has(neighbor)) {
                    visited.add(neighbor);
                    queue.push(neighbor);
                }
            }
        }
        components.push(component);
    }
    return components;
}

/**
 * Compute edge density: 2·E / (V·(V-1)) for undirected, E / (V·(V-1)) for directed.
 *
 * @param {number} nodeCount
 * @param {number} edgeCount
 * @returns {number} Density [0, 1]
 */
export function edgeDensity(nodeCount, edgeCount) {
    if (nodeCount < 2) return 0;
    return edgeCount / (nodeCount * (nodeCount - 1));
}

/**
 * Compute the longest path in the temporal subgraph (DAG).
 * Uses only temporal edges (precedes, causes, succeeds).
 *
 * @param {Array} nodes
 * @param {Array} edges
 * @returns {{ length: number, path: string[] }}
 */
export function longestTemporalChain(nodes, edges) {
    const TEMPORAL = new Set(['precedes', 'causes', 'succeeds']);
    const temporalEdges = edges.filter((e) => TEMPORAL.has(e.kind));
    const nodeIds = nodes.map((n) => n.id);

    // Topo sort (Kahn's)
    const inDeg = new Map(nodeIds.map((id) => [id, 0]));
    const adj = new Map(nodeIds.map((id) => [id, []]));
    for (const e of temporalEdges) {
        if (!adj.has(e.from) || !adj.has(e.to)) continue;
        adj.get(e.from).push(e.to);
        inDeg.set(e.to, inDeg.get(e.to) + 1);
    }
    const queue = nodeIds.filter((id) => inDeg.get(id) === 0);
    const topo = [];
    while (queue.length) {
        const v = queue.shift();
        topo.push(v);
        for (const w of adj.get(v)) {
            inDeg.set(w, inDeg.get(w) - 1);
            if (inDeg.get(w) === 0) queue.push(w);
        }
    }

    // Longest path via DP
    const dist = new Map(topo.map((id) => [id, 1]));
    const parent = new Map(topo.map((id) => [id, null]));
    let maxNode = topo[0] || null;

    for (const u of topo) {
        for (const v of adj.get(u)) {
            const d = dist.get(u) + 1;
            if (d > dist.get(v)) {
                dist.set(v, d);
                parent.set(v, u);
            }
        }
        if (dist.get(u) > dist.get(maxNode)) maxNode = u;
    }

    // Reconstruct path
    const path = [];
    let cur = maxNode;
    while (cur) {
        path.unshift(cur);
        cur = parent.get(cur);
    }

    return { length: path.length, path };
}

/**
 * Compute clustering coefficient for each node (directed → use undirected projection).
 *
 * @param {Array} nodes
 * @param {Array} edges
 * @returns {Map<string, number>} nodeId → coefficient [0, 1]
 */
export function clusteringCoefficient(nodes, edges) {
    // Undirected adjacency
    const adj = new Map(nodes.map((n) => [n.id, new Set()]));
    for (const e of edges) {
        if (adj.has(e.from) && adj.has(e.to)) {
            adj.get(e.from).add(e.to);
            adj.get(e.to).add(e.from);
        }
    }

    const result = new Map();
    for (const node of nodes) {
        const neighbors = adj.get(node.id);
        const k = neighbors.size;
        if (k < 2) {
            result.set(node.id, 0);
            continue;
        }
        // Count edges between neighbors
        let links = 0;
        const neighborArr = [...neighbors];
        for (let i = 0; i < neighborArr.length; i++) {
            for (let j = i + 1; j < neighborArr.length; j++) {
                if (adj.get(neighborArr[i]).has(neighborArr[j])) links++;
            }
        }
        result.set(node.id, (2 * links) / (k * (k - 1)));
    }
    return result;
}

/**
 * Full analysis computation.
 *
 * @param {object} doc - TimelineDoc
 * @returns {object} All metrics
 */
export function computeAnalysis(doc) {
    const { nodes = [], edges = [] } = doc;
    const degree = degreeCentrality(nodes, edges);
    const betweenness = betweennessCentrality(nodes, edges);
    const components = connectedComponents(nodes, edges);
    const density = edgeDensity(nodes.length, edges.length);
    const chain = longestTemporalChain(nodes, edges);
    const clustering = clusteringCoefficient(nodes, edges);

    // Top 5 by degree
    const topDegree = [...degree.entries()]
        .sort((a, b) => b[1].total - a[1].total)
        .slice(0, 5)
        .map(([id, d]) => ({ id, ...d }));

    // Top 5 by betweenness
    const topBetweenness = [...betweenness.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([id, score]) => ({ id, score }));

    return {
        nodeCount: nodes.length,
        edgeCount: edges.length,
        density,
        componentCount: components.length,
        components,
        topDegree,
        topBetweenness,
        longestChain: chain,
        degree,
        betweenness,
        clustering,
    };
}
