import { evaluateFilter } from './filterParser.js';
// ─── Containment Tree ──────────────────────────────────────────────────────

export function buildContainmentTree(nodes, edges) {
  nodes = nodes || [];
  edges = edges || [];
  const tree = new Map();
  for (const n of nodes) {
    tree.set(n.id, { parent: null, children: [] });
  }
  for (const e of edges) {
    if (e.kind !== 'contains') continue;
    const from = tree.get(e.from);
    const to = tree.get(e.to);
    if (!from || !to) continue;
    from.children.push(e.to);
    to.parent = e.from;
  }
  return tree;
}

// ─── LOD ───────────────────────────────────────────────────────────────────

export function computeLODLevel(ppy) {
  if (ppy < 0.5) return 'far';
  if (ppy < 2) return 'med-far';
  if (ppy < 10) return 'med';
  if (ppy < 50) return 'near';
  return 'close';
}

export function cullNodes(nodes, containmentTree, ppy) {
  const visible = new Set();
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));

  function visualWidth(node) {
    if (!node.time?.derived) return 8;
    const { start, end } = node.time.derived;
    if (end != null) return Math.max(4, (end - start) * ppy);
    return 8;
  }

  function isVisible(id) {
    if (visible.has(id)) return true;
    const entry = containmentTree.get(id);
    if (!entry || !entry.parent) {
      visible.add(id);
      return true;
    }
    const parentVisible = isVisible(entry.parent);
    if (!parentVisible) return false;
    const parent = nodeMap.get(entry.parent);
    const child = nodeMap.get(id);
    if (!parent || !child) { visible.add(id); return true; }
    const pw = visualWidth(parent);
    const cw = visualWidth(child);
    if (cw < 0.4 * pw && pw < 60) return false;
    visible.add(id);
    return true;
  }

  for (const n of nodes) isVisible(n.id);
  return visible;
}

// ─── Edge Color ────────────────────────────────────────────────────────────

const EDGE_COLOR_DEFAULTS = {
  causes: '#2563eb', precedes: '#2563eb', concurrent: '#2563eb',
  contains: '#2563eb', synchronizes: '#2563eb',
  responds: '#7c3aed', prophesies: '#7c3aed', fulfills: '#7c3aed',
  types: '#7c3aed', escalates: '#7c3aed', contrasts: '#7c3aed',
  covenants: '#7c3aed',
  father_of: '#059669', teacher_of: '#059669', succeeds: '#059669',
  rival_of: '#059669', allied_with: '#059669', vassal_of: '#059669',
  located_in: '#059669', governs: '#059669',
  part_of: '#6b7280', echoes: '#6b7280', references: '#6b7280',
};

export function getEdgeColor(edge) {
  return edge.color || EDGE_COLOR_DEFAULTS[edge.kind] || '#6b7280';
}

// ─── Node Shape ────────────────────────────────────────────────────────────

export function getNodeShape(node) {
  switch (node.kind) {
    case 'event':     return { type: 'circle', r: 6 };
    case 'span':      return { type: 'rect', h: 14 };
    case 'person':    return { type: 'circle', r: 5 };
    case 'place':     return { type: 'diamond', r: 7 };
    case 'covenant':  return { type: 'circle', r: 8, doubleStroke: true };
    case 'book':      return { type: 'rect', w: 16, h: 10 };
    case 'political': return { type: 'rect', h: 12, dashed: true };
    case 'theme':     return { type: 'circle', r: 6, dashed: true };
    case 'period':    return { type: 'rect', h: 20, opacity: 0.4 };
    default:          return { type: 'circle', r: 6 };
  }
}

// ─── Track Assignment ──────────────────────────────────────────────────────

export function assignTracks(nodes, display) {
  nodes = nodes || [];
  const tracks = display?.tracks || [];
  const assignment = new Map();

  for (const node of nodes) {
    let trackIdx = tracks.length;
    for (let i = 0; i < tracks.length; i++) {
      if (matchesFilter(node, tracks[i].filter)) {
        trackIdx = i;
        break;
      }
    }
    assignment.set(node.id, trackIdx);
  }
  return assignment;
}

function matchesFilter(node, filterStr) {
  if (!filterStr) return true;
  const clauses = filterStr.split(/\s+AND\s+/i);
  return clauses.every((clause) => {
    const match = clause.trim().match(/^(\w+)\s*(==|!=)\s*'([^']*)'$/);
    if (!match) return true;
    const [, field, op, value] = match;
    const nodeVal = String(node[field] ?? '');
    return op === '==' ? nodeVal === value : nodeVal !== value;
  });
}

// ─── Computed Gaps ─────────────────────────────────────────────────────────

export function computeGaps(sortedNodes) {
  const timed = sortedNodes.filter((n) => n.time?.derived?.start != null);
  const gaps = [];
  for (let i = 0; i < timed.length - 1; i++) {
    const a = timed[i];
    const b = timed[i + 1];
    const aEnd = a.time?.derived?.end ?? a.time?.derived?.start;
    const bStart = b.time?.derived?.start;
    const gap = bStart - aEnd;
    if (gap > 0) gaps.push({ fromId: a.id, toId: b.id, gapYears: gap });
  }
  return gaps;
}   

// ─── Time Axis ─────────────────────────────────────────────────────────────

export function timeTicks(yearStart, yearEnd, targetCount = 10) {
  const range = yearEnd - yearStart;
  const rawStep = range / targetCount;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const residual = rawStep / magnitude;
  let step;
  if (residual <= 1.5) step = magnitude;
  else if (residual <= 3.5) step = 2 * magnitude;
  else if (residual <= 7.5) step = 5 * magnitude;
  else step = 10 * magnitude;

  const ticks = [];
  let t = Math.ceil(yearStart / step) * step;
  while (t <= yearEnd) {
    ticks.push(t);
    t += step;
  }
  return ticks;
}

export function formatYear(year) {
  if (year < 0) return `${Math.abs(year)} BC`;
  if (year === 0) return '1 BC';
  return `${year} AD`;
}

// ─── Kind Fill ─────────────────────────────────────────────────────────────

export function getKindFill(kind) {
  const fills = {
    event: '#3b82f6',
    span: '#60a5fa',
    person: '#f59e0b',
    place: '#10b981',
    covenant: '#8b5cf6',
    book: '#6b7280',
    political: '#ef4444',
    theme: '#a78bfa',
    period: '#d1d5db',
  };
  return fills[kind] || '#6b7280';
}
// ─── Node Creation ─────────────────────────────────────────────────────────

const KIND_PREFIXES = {
  event: 'evt', span: 'span', person: 'person', place: 'place',
  covenant: 'cov', book: 'book', political: 'pol', theme: 'theme', period: 'period',
};

export function generateNodeId(kind, existingNodes) {
  const prefix = KIND_PREFIXES[kind] || 'node';
  const taken = new Set(existingNodes.map((n) => n.id));
  let n = 1;
  while (taken.has(`${prefix}-${n}`)) n++;
  return `${prefix}-${n}`;
}

export function defaultLabel(kind) {
  const labels = {
    event: 'New Event', span: 'New Span', person: 'New Person',
    place: 'New Place', covenant: 'New Covenant', book: 'New Book',
    political: 'New Political Entity', theme: 'New Theme', period: 'New Period',
  };
  return labels[kind] || 'New Node';
}

export function createNode(kind, year, existingNodes) {
  return {
    id: generateNodeId(kind, existingNodes),
    kind,
    label: defaultLabel(kind),
    time: {
      derived: { start: year, end: year },
      confidence: 'undated',
    },
  };
}
// ─── Edge Creation ─────────────────────────────────────────────────────────

export function generateEdgeId(existingEdges) {
  const taken = new Set(existingEdges.map((e) => e.id));
  let n = 1;
  while (taken.has(`edge-${n}`)) n++;
  return `edge-${n}`;
}

export function createEdge(fromId, toId, kind, confidence, existingEdges, extras = {}) {
  const edge = {
    id: generateEdgeId(existingEdges),
    from: fromId,
    to: toId,
    kind,
    confidence,
  };
  if (extras.color) edge.color = extras.color;
  if (extras.subtype) edge.subtype = extras.subtype;
  if (extras.claim) edge.claim = extras.claim;
  return edge;
}

// ─── Track Helpers ─────────────────────────────────────────────────────────

export function generateTrackId(existingTracks) {
  const taken = new Set(existingTracks.map((t) => t.id));
  let n = 1;
  while (taken.has(`track-${n}`)) n++;
  return `track-${n}`;
}

export function createTrack(label, color, filter, existingTracks) {
  return {
    id: generateTrackId(existingTracks),
    label,
    color,
    filter: filter || '',
    visible: true,
  };
}

// ─── Search Query Parser ─────────────────────────────────────────────────────

const SEARCH_FIELDS = new Set([
  'kind', 'confidence', 'tag', 'subtype', 'before', 'after',
]);

/**
 * Parse a search query string into structured parts.
 *
 * Grammar:
 *   query := (fieldToken | quotedPhrase | bareWord)*
 *   fieldToken := field ":" value
 *   quotedPhrase := '"' text '"'
 *   bareWord := any text not matching the above
 *
 * Field tokens:
 *   kind:person, confidence:speculative, tag:messianic, subtype:miracle
 *   before:-1000, after:-586
 *
 * @param {string} str - raw search input
 * @returns {{ text: string, filters: Array<{field: string, value: any}>, timeRange?: {before?: number, after?: number} }}
 */
export function parseSearchQuery(str) {
  const result = { text: '', filters: [], timeRange: undefined };
  if (!str || !str.trim()) return result;

  const tokens = [];
  let i = 0;
  const input = str.trim();

  while (i < input.length) {
    // Skip whitespace
    if (/\s/.test(input[i])) { i++; continue; }

    // Quoted phrase
    if (input[i] === '"') {
      let j = i + 1;
      while (j < input.length && input[j] !== '"') j++;
      if (j >= input.length) {
        // Unterminated quote — treat rest as bare text
        tokens.push({ type: 'text', value: input.slice(i + 1) });
        break;
      }
      tokens.push({ type: 'text', value: input.slice(i + 1, j), exact: true });
      i = j + 1;
      continue;
    }

    // Bare word / field token
    let j = i;
    while (j < input.length && !/\s/.test(input[j]) && input[j] !== '"') j++;
    const word = input.slice(i, j);
    i = j;

    // Check for field:value pattern
    const colonIdx = word.indexOf(':');
    if (colonIdx > 0) {
      const field = word.slice(0, colonIdx).toLowerCase();
      const value = word.slice(colonIdx + 1);
      if (SEARCH_FIELDS.has(field) && value.length > 0) {
        if (field === 'before' || field === 'after') {
          const year = Number(value);
          if (!isNaN(year)) {
            if (!result.timeRange) result.timeRange = {};
            result.timeRange[field] = year;
            continue;
          }
          // Not a valid number — treat as bare text
          tokens.push({ type: 'text', value: word });
          continue;
        }
        tokens.push({ type: 'filter', field, value });
        continue;
      }
    }

    // Bare text
    tokens.push({ type: 'text', value: word });
  }

  // Assemble text (space-joined, exact phrases marked)
  const textParts = tokens.filter((t) => t.type === 'text');
  result.text = textParts.map((t) => t.value).join(' ').toLowerCase();
  result.exactPhrases = textParts.filter((t) => t.exact).map((t) => t.value.toLowerCase());

  // Assemble field filters
  result.filters = tokens
  .filter((t) => t.type === 'filter')
  .map(({ field, value }) => ({ field, value }));

  return result;
}

/**
 * Search nodes against a parsed query.
 * Returns a Set of matching node IDs.
 *
 * Matching logic (ALL must pass — AND logic):
 *   - text: every text token must appear in at least one searchable field
 *   - exact phrases: the full phrase must appear as a substring
 *   - field filters: node's field must match (tag: checks array membership)
 *   - timeRange: node's derived.start must be within [after, before]
 *
 * @param {Array} nodes - Node array from the timeline doc
 * @param {{ text: string, exactPhrases?: string[], filters: Array<{field: string, value: string}>, timeRange?: {before?: number, after?: number} }} parsed
 * @returns {Set<string>} matching node IDs
 */
export function searchNodes(nodes, parsed) {
  nodes = nodes || [];
  if (!parsed.text && !parsed.filters.length && !parsed.timeRange) {
    // Empty query → match everything
    return new Set(nodes.map((n) => n.id));
  }

  const results = new Set();

  for (const node of nodes) {
    if (!matchesText(node, parsed)) continue;
    if (!matchesFilters(node, parsed.filters)) continue;
    if (!matchesTimeRange(node, parsed.timeRange)) continue;
    results.add(node.id);
  }

  return results;
}

// ─── Internal helpers ────────────────────────────────────────────────────────

function getSearchableText(node) {
  const parts = [
    node.label,
    node.note,
    node.subtype,
    node.group,
    ...(node.tags || []),
    ...(node.roles || []),
    ...(node.source || []),
    ...(node.time?.derivation?.steps || []),
  ];
  // Edge claim isn't on nodes, but if we ever search edges we'd add it there
  return parts.filter(Boolean).join(' ').toLowerCase();
}

function matchesText(node, parsed) {
  if (!parsed.text && (!parsed.exactPhrases || !parsed.exactPhrases.length)) return true;

  const haystack = getSearchableText(node);

  // Exact phrases must appear as substrings
  if (parsed.exactPhrases?.length) {
    for (const phrase of parsed.exactPhrases) {
      if (!haystack.includes(phrase)) return false;
    }
  }

  // Bare text: every space-separated token must appear in the haystack
  if (parsed.text) {
    const tokens = parsed.text.split(/\s+/).filter(Boolean);
    for (const token of tokens) {
      if (!haystack.includes(token)) return false;
    }
  }

  return true;
}

function matchesFilters(node, filters) {
  for (const f of filters) {
    switch (f.field) {
      case 'kind':
        if (node.kind !== f.value) return false;
        break;
      case 'confidence':
        if (node.confidence !== f.value) return false;
        break;
      case 'tag':
        if (!node.tags?.includes(f.value)) return false;
        break;
      case 'subtype':
        if (node.subtype !== f.value) return false;
        break;
      default:
        break; // before/after handled by timeRange
    }
  }
  return true;
}

function matchesTimeRange(node, timeRange) {
  if (!timeRange) return true;
  const start = node.time?.derived?.start;
  if (start == null) return false; // undated nodes don't match time filters
  if (timeRange.before != null && start > timeRange.before) return false;
  if (timeRange.after != null && start < timeRange.after) return false;
  return true;
}

// ─── Combine Search + Filters → Dimmed Set ───────────────────────────────────

/**
 * Compute the set of node IDs that should be dimmed on the canvas.
 *
 * Rules:
 *   - If search is closed AND no active filters → empty set (no dimming).
 *   - If search is open (parsed is non-null):
 *       A node is dimmed if it is NOT in the search result set.
 *   - If active filters exist (clauses.length > 0):
 *       A node is dimmed if it FAILS any filter clause.
 *   - If both are active:
 *       A node is dimmed if it fails EITHER the search OR the filters.
 *       (Must pass both to remain at full opacity.)
 *
 * @param {object} doc - The TimelineDoc (nodes array)
 * @param {object|null} parsedSearch - Result of parseSearchQuery(), or null if search is closed
 * @param {Array<{field: string, op: string, value: any}>} filterClauses - Active filter clauses (from presets or manual)
 * @returns {Set<string>} Set of node IDs to dim
 */
export function applySearchAndFilters(doc, parsedSearch, filterClauses) {
  const hasSearch = parsedSearch != null && (
    parsedSearch.text ||
    parsedSearch.filters?.length ||
    parsedSearch.timeRange
  );
  const hasFilters = filterClauses && filterClauses.length > 0;

  // Nothing active → no dimming
  if (!hasSearch && !hasFilters) return new Set();

  const nodes = doc.nodes || [];
  const dimmed = new Set();

  // Pre-compute search matches (only if search is active)
  let searchMatchIds = null;
  if (hasSearch) {
    searchMatchIds = searchNodes(nodes, parsedSearch);
  }

  // Pre-compute filter AST (only if filters are active)
  let filterAst = null;
  if (hasFilters) {
    filterAst = { clauses: filterClauses };
  }

  for (const node of nodes) {
    let shouldDim = false;

    if (hasSearch && !searchMatchIds.has(node.id)) {
      shouldDim = true;
    }

    if (!shouldDim && hasFilters && !evaluateFilter(filterAst, node)) {
      shouldDim = true;
    }

    if (shouldDim) {
      dimmed.add(node.id);
    }
  }

  return dimmed;
}

// ─── Duplicate (Phase 10) ────────────────────────────────────────────────────

/**
 * Clone selected nodes and edges for Ctrl+D duplicate.
 *
 * Rules:
 *   - Each selected node gets a new sequential ID per kind, label + " (copy)".
 *   - Selected edges are duplicated with new IDs; `from`/`to` are remapped to
 *     new node IDs where the endpoint was in the selection, otherwise kept.
 *   - Edges NOT explicitly selected but whose BOTH endpoints are in the
 *     selection are also duplicated (they'd be orphaned otherwise).
 *
 * @param {string[]} nodeIds - IDs of selected nodes
 * @param {string[]} edgeIds - IDs of selected edges
 * @param {object} doc - The TimelineDoc ({ nodes, edges })
 * @returns {{ newNodes: object[], newEdges: object[] }}
 */
export function duplicateNodesAndEdges(nodeIds, edgeIds, doc) {
  const nodes = doc.nodes || [];
  const edges = doc.edges || [];
  const nodeSet = new Set(nodeIds);

  // ── Clone nodes ──
  const idMap = new Map(); // oldId → newId
  const newNodes = [];
  const allNodesForIdGen = [...nodes];

  for (const id of nodeIds) {
    const orig = nodes.find((n) => n.id === id);
    if (!orig) continue;
    const newId = generateNodeId(orig.kind, allNodesForIdGen);
    idMap.set(id, newId);
    const copy = structuredClone(orig);
    copy.id = newId;
    copy.label = orig.label + ' (copy)';
    copy.locked = false;
    newNodes.push(copy);
    allNodesForIdGen.push(copy);
  }

  // ── Clone edges ──
  const newEdges = [];
  const allEdgesForIdGen = [...edges];
  const seenOrigIds = new Set();

  // 1) Explicitly selected edges
  for (const id of edgeIds) {
    const orig = edges.find((e) => e.id === id);
    if (!orig) continue;
    seenOrigIds.add(orig.id);
    const newFrom = idMap.get(orig.from) || orig.from;
    const newTo = idMap.get(orig.to) || orig.to;
    const copy = structuredClone(orig);
    copy.id = generateEdgeId(allEdgesForIdGen);
    copy.from = newFrom;
    copy.to = newTo;
    copy.locked = false;
    newEdges.push(copy);
    allEdgesForIdGen.push(copy);
  }

  // 2) Implicit edges (both endpoints in selection, not already handled)
  for (const e of edges) {
    if (seenOrigIds.has(e.id)) continue;
    if (nodeSet.has(e.from) && nodeSet.has(e.to)) {
      const copy = structuredClone(e);
      copy.id = generateEdgeId(allEdgesForIdGen);
      copy.from = idMap.get(e.from);
      copy.to = idMap.get(e.to);
      copy.locked = false;
      newEdges.push(copy);
      allEdgesForIdGen.push(copy);
    }
  }

  return { newNodes, newEdges };
}
