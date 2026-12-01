import { describe, it, expect } from 'vitest';
import {
    buildContainmentTree, computeLODLevel, cullNodes,
    getEdgeColor, getNodeShape, assignTracks, computeGaps,
    timeTicks, formatYear, generateNodeId, defaultLabel,
    createNode, generateEdgeId, createEdge, createTrack,
    generateTrackId, duplicateNodesAndEdges
} from '../../utils/timelineUtils.js';


describe('buildContainmentTree', () => {
  it('builds parent-child from contains edges', () => {
    const nodes = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
    const edges = [
      { from: 'a', to: 'b', kind: 'contains' },
      { from: 'b', to: 'c', kind: 'contains' },
    ];
    const tree = buildContainmentTree(nodes, edges);
    expect(tree.get('b').parent).toBe('a');
    expect(tree.get('c').parent).toBe('b');
    expect(tree.get('a').parent).toBeNull();
    expect(tree.get('a').children).toEqual(['b']);
  });

  it('ignores non-contains edges', () => {
    const nodes = [{ id: 'a' }, { id: 'b' }];
    const edges = [{ from: 'a', to: 'b', kind: 'causes' }];
    const tree = buildContainmentTree(nodes, edges);
    expect(tree.get('b').parent).toBeNull();
  });
});

describe('computeLODLevel', () => {
  it('returns correct level for boundary values', () => {
    expect(computeLODLevel(0.1)).toBe('far');
    expect(computeLODLevel(0.49)).toBe('far');
    expect(computeLODLevel(0.5)).toBe('med-far');
    expect(computeLODLevel(1.9)).toBe('med-far');
    expect(computeLODLevel(2)).toBe('med');
    expect(computeLODLevel(9.9)).toBe('med');
    expect(computeLODLevel(10)).toBe('near');
    expect(computeLODLevel(49)).toBe('near');
    expect(computeLODLevel(50)).toBe('close');
    expect(computeLODLevel(100)).toBe('close');
  });
});

describe('cullNodes', () => {
  it('hides child when < 40% of parent AND parent < 60px', () => {
    const nodes = [
      { id: 'parent', kind: 'span', time: { derived: { start: -100, end: -90 } } },
      { id: 'child', kind: 'event', time: { derived: { start: -95 } } },
    ];
    const edges = [{ from: 'parent', to: 'child', kind: 'contains' }];
    const tree = buildContainmentTree(nodes, edges);
    // ppy=3: parent=30px (<60), child=8px. 8 < 0.4*30=12 → hidden
    const visible = cullNodes(nodes, tree, 3);
    expect(visible.has('parent')).toBe(true);
    expect(visible.has('child')).toBe(false);
  });

  it('hides grandchild when parent is hidden', () => {
    const nodes = [
      { id: 'grand', kind: 'period', time: { derived: { start: -100, end: -90 } } },
      { id: 'mid', kind: 'span', time: { derived: { start: -98, end: -97 } } },
      { id: 'leaf', kind: 'event', time: { derived: { start: -97.5 } } },
    ];
    const edges = [
      { from: 'grand', to: 'mid', kind: 'contains' },
      { from: 'mid', to: 'leaf', kind: 'contains' },
    ];
    const tree = buildContainmentTree(nodes, edges);
    // ppy=3: grand=30px, mid=3px. 3 < 0.4*30=12 → mid hidden.
    // leaf: parent (mid) hidden → leaf hidden.
    const visible = cullNodes(nodes, tree, 3);
    expect(visible.has('grand')).toBe(true);
    expect(visible.has('mid')).toBe(false);
    expect(visible.has('leaf')).toBe(false);
  });

  it('shows all nodes at high zoom', () => {
    const nodes = [
      { id: 'parent', kind: 'span', time: { derived: { start: -100, end: -90 } } },
      { id: 'child', kind: 'event', time: { derived: { start: -95 } } },
    ];
    const edges = [{ from: 'parent', to: 'child', kind: 'contains' }];
    const tree = buildContainmentTree(nodes, edges);
    // ppy=100: parent=1000px (>60) → no cull
    const visible = cullNodes(nodes, tree, 100);
    expect(visible.has('parent')).toBe(true);
    expect(visible.has('child')).toBe(true);
  });
});

describe('getEdgeColor', () => {
  it('returns edge.color if set', () => {
    expect(getEdgeColor({ kind: 'causes', color: '#ff0000' })).toBe('#ff0000');
  });
  it('returns kind default when color absent', () => {
    expect(getEdgeColor({ kind: 'causes' })).toBe('#2563eb');
    expect(getEdgeColor({ kind: 'types' })).toBe('#7c3aed');
    expect(getEdgeColor({ kind: 'father_of' })).toBe('#059669');
    expect(getEdgeColor({ kind: 'part_of' })).toBe('#6b7280');
  });
});

describe('getNodeShape', () => {
  it('returns correct shape per kind', () => {
    expect(getNodeShape({ kind: 'event' }).type).toBe('circle');
    expect(getNodeShape({ kind: 'span' }).type).toBe('rect');
    expect(getNodeShape({ kind: 'place' }).type).toBe('diamond');
    expect(getNodeShape({ kind: 'period' }).opacity).toBe(0.4);
  });
});

describe('assignTracks', () => {
  it('assigns matching nodes to correct track', () => {
    const nodes = [
      { id: 'a', kind: 'person', group: 'kings' },
      { id: 'b', kind: 'event' },
    ];
    const display = {
      tracks: [{ id: 't1', label: 'Kings', color: '#f00', filter: "kind == 'person' AND group == 'kings'" }],
    };
    const result = assignTracks(nodes, display);
    expect(result.get('a')).toBe(0);
    expect(result.get('b')).toBe(1);
  });

  it('puts all nodes in default lane when no tracks', () => {
    const nodes = [{ id: 'a', kind: 'event' }];
    const result = assignTracks(nodes, undefined);
    expect(result.get('a')).toBe(0);
  });
});

describe('computeGaps', () => {
  it('computes year gaps between consecutive nodes', () => {
    const nodes = [
      { id: 'a', time: { derived: { start: -2000, end: -1900 } } },
      { id: 'b', time: { derived: { start: -1500 } } },
      { id: 'c', time: { derived: { start: -1000 } } },
    ];
    const gaps = computeGaps(nodes);
    expect(gaps).toEqual([
      { fromId: 'a', toId: 'b', gapYears: 400 },
      { fromId: 'b', toId: 'c', gapYears: 500 },
    ]);
  });

  it('skips nodes without time', () => {
    const nodes = [
      { id: 'a', time: { derived: { start: -2000 } } },
      { id: 'b' },
      { id: 'c', time: { derived: { start: -1000 } } },
    ];
    const gaps = computeGaps(nodes);
    expect(gaps).toEqual([{ fromId: 'a', toId: 'c', gapYears: 1000 }]);
  });
});

describe('timeTicks', () => {
  it('generates reasonable ticks for 3000-year range', () => {
    const ticks = timeTicks(-2000, 1000, 10);
    expect(ticks.length).toBeGreaterThanOrEqual(5);
    expect(ticks.length).toBeLessThanOrEqual(20);
    expect(ticks[0]).toBeGreaterThanOrEqual(-2000);
    expect(ticks[ticks.length - 1]).toBeLessThanOrEqual(1000);
  });
});

describe('formatYear', () => {
  it('formats BC and AD correctly', () => {
    expect(formatYear(-1446)).toBe('1446 BC');
    expect(formatYear(0)).toBe('1 BC');
    expect(formatYear(30)).toBe('30 AD');
  });
});

describe('generateNodeId', () => {
  it('returns kind-1 when no conflicts', () => {
    expect(generateNodeId('event', [])).toBe('evt-1');
  });
  it('increments past existing IDs', () => {
    const nodes = [{ id: 'evt-1' }, { id: 'evt-2' }];
    expect(generateNodeId('event', nodes)).toBe('evt-3');
  });
  it('uses kind-specific prefix', () => {
    expect(generateNodeId('person', [])).toBe('person-1');
    expect(generateNodeId('covenant', [])).toBe('cov-1');
  });
});

describe('defaultLabel', () => {
  it('returns correct label for each kind', () => {
    expect(defaultLabel('event')).toBe('New Event');
    expect(defaultLabel('person')).toBe('New Person');
    expect(defaultLabel('period')).toBe('New Period');
  });
});

describe('createNode', () => {
  it('creates a valid node object', () => {
    const node = createNode('event', -1446, []);
    expect(node.id).toBe('evt-1');
    expect(node.kind).toBe('event');
    expect(node.label).toBe('New Event');
    expect(node.time.derived.start).toBe(-1446);
    expect(node.time.derived.end).toBe(-1446);
    expect(node.time.confidence).toBe('undated');
  });
  it('avoids ID collision', () => {
    const existing = [{ id: 'evt-1' }];
    const node = createNode('event', -100, existing);
    expect(node.id).toBe('evt-2');
  });
});
describe('generateEdgeId', () => {
  it('returns edge-1 when no edges exist', () => {
    expect(generateEdgeId([])).toBe('edge-1');
  });
  it('skips taken ids', () => {
    const edges = [{ id: 'edge-1' }, { id: 'edge-2' }];
    expect(generateEdgeId(edges)).toBe('edge-3');
  });
});

describe('createEdge', () => {
  it('creates a minimal edge', () => {
    const e = createEdge('a', 'b', 'precedes', 'probable', []);
    expect(e).toEqual({ id: 'edge-1', from: 'a', to: 'b', kind: 'precedes', confidence: 'probable' });
  });
  it('includes optional extras', () => {
    const e = createEdge('a', 'b', 'types', 'traditional', [], { color: '#ff0000', subtype: 'miracle' });
    expect(e.color).toBe('#ff0000');
    expect(e.subtype).toBe('miracle');
  });
});

describe('generateTrackId', () => {
  it('returns track-1 when no tracks exist', () => {
    expect(generateTrackId([])).toBe('track-1');
  });
  it('skips taken ids', () => {
    expect(generateTrackId([{ id: 'track-1' }])).toBe('track-2');
  });
});

describe('createTrack', () => {
  it('creates a track with defaults', () => {
    const t = createTrack('Kings', '#2563eb', '', []);
    expect(t).toEqual({ id: 'track-1', label: 'Kings', color: '#2563eb', filter: '', visible: true });
  });
});

// ─── Appended to existing timelineUtils.test.js ──────────────────────────────

import { describe, it, expect } from 'vitest';
import {
  parseSearchQuery,
  searchNodes,
  applySearchAndFilters,
} from '../../utils/timelineUtils.js';
import { evaluateFilter } from '../../utils/filterParser.js';

// ─── Shared fixture ──────────────────────────────────────────────────────────

const testNodes = [
  { id: 'evt-1', kind: 'event', label: 'Exodus', subtype: 'miracle', group: 'israel', confidence: 'scriptural', tags: ['pentateuch', 'messianic'], time: { derived: { start: -1446, end: -1446 } }, note: 'Israel leaves Egypt' },
{ id: 'evt-2', kind: 'event', label: 'Fall of Jerusalem', subtype: 'judgment', group: 'judah', confidence: 'traditional', tags: ['major-prophets'], time: { derived: { start: -586, end: -586 } }, note: 'Babylon destroys the temple' },
{ id: 'person-1', kind: 'person', label: 'Moses', subtype: 'patriarch', group: 'israel', confidence: 'scriptural', roles: ['prophet', 'judge'], tags: ['pentateuch'], time: { derived: { start: -1526, end: -1446 } } },
{ id: 'person-2', kind: 'person', label: 'Josiah', subtype: 'king', group: 'judah', confidence: 'scriptural', roles: ['king'], tags: [], time: { derived: { start: -640, end: -609 } } },
{ id: 'cov-1', kind: 'covenant', label: 'Mosaic Covenant', status: 'fulfilled', confidence: 'scriptural', tags: ['pentateuch'], time: { derived: { start: -1446, end: null } } },
{ id: 'period-1', kind: 'period', label: 'Intertestamental', group: 'world', confidence: 'inferred', tags: [], time: { derived: { start: -400, end: 4 } } },
{ id: 'theme-1', kind: 'theme', label: 'Redemption', confidence: 'scriptural', tags: ['messianic'] },
{ id: 'pol-1', kind: 'political', label: 'Babylon', group: 'world', trajectory: 'declining', confidence: 'traditional', tags: [], time: { derived: { start: -626, end: -539 } } },
];

const testDoc = {
  meta: { title: 'Test', schemaVersion: 1, yearRange: [-2000, 100] },
  nodes: testNodes,
  edges: [],
};

// ─── parseSearchQuery ────────────────────────────────────────────────────────

describe('parseSearchQuery', () => {
  it('returns empty result for empty string', () => {
    expect(parseSearchQuery('')).toEqual({ text: '', filters: [], timeRange: undefined });
  });

  it('parses bare text', () => {
    const r = parseSearchQuery('exodus');
    expect(r.text).toBe('exodus');
    expect(r.filters).toHaveLength(0);
  });

  it('parses field:value filter', () => {
    const r = parseSearchQuery('kind:person');
    expect(r.text).toBe('');
    expect(r.filters).toEqual([{ field: 'kind', value: 'person' }]);
  });

  it('parses multiple field filters', () => {
    const r = parseSearchQuery('kind:person tag:messianic');
    expect(r.filters).toEqual([
      { field: 'kind', value: 'person' },
      { field: 'tag', value: 'messianic' },
    ]);
  });

  it('parses quoted exact phrase', () => {
    const r = parseSearchQuery('"fall of jerusalem"');
    expect(r.text).toBe('fall of jerusalem');
    expect(r.exactPhrases).toEqual(['fall of jerusalem']);
  });

  it('parses mixed text and filters', () => {
    const r = parseSearchQuery('exodus kind:event');
    expect(r.text).toBe('exodus');
    expect(r.filters).toEqual([{ field: 'kind', value: 'event' }]);
  });

  it('parses before: time filter', () => {
    const r = parseSearchQuery('kind:event before:-586');
    expect(r.timeRange).toEqual({ before: -586 });
  });

  it('parses after: time filter', () => {
    const r = parseSearchQuery('after:-1000');
    expect(r.timeRange).toEqual({ after: -1000 });
  });

  it('parses before and after together', () => {
    const r = parseSearchQuery('before:-500 after:-1000');
    expect(r.timeRange).toEqual({ before: -500, after: -1000 });
  });

  it('ignores unknown field tokens (treats as text)', () => {
    const r = parseSearchQuery('foo:bar');
    expect(r.text).toBe('foo:bar');
    expect(r.filters).toHaveLength(0);
  });

  it('handles non-numeric before/after as text', () => {
    const r = parseSearchQuery('before:abc');
    expect(r.text).toBe('before:abc');
    expect(r.timeRange).toBeUndefined();
  });
});

// ─── searchNodes ─────────────────────────────────────────────────────────────

describe('searchNodes', () => {
  it('returns all IDs for empty query', () => {
    const result = searchNodes(testNodes, parseSearchQuery(''));
    expect(result.size).toBe(testNodes.length);
  });

  it('matches by label text', () => {
    const result = searchNodes(testNodes, parseSearchQuery('exodus'));
    expect(result.has('evt-1')).toBe(true);
    expect(result.has('evt-2')).toBe(false);
  });

  it('matches by note text', () => {
    const result = searchNodes(testNodes, parseSearchQuery('babylon'));
    expect(result.has('evt-2')).toBe(true);
    expect(result.has('pol-1')).toBe(true); // "Babylon" is in label → matches
  });

  it('matches by tag', () => {
    const result = searchNodes(testNodes, parseSearchQuery('tag:pentateuch'));
    expect(result.has('evt-1')).toBe(true);
    expect(result.has('person-1')).toBe(true);
    expect(result.has('cov-1')).toBe(true);
    expect(result.has('evt-2')).toBe(false);
  });

  it('matches by kind filter', () => {
    const result = searchNodes(testNodes, parseSearchQuery('kind:person'));
    expect(result.has('person-1')).toBe(true);
    expect(result.has('person-2')).toBe(true);
    expect(result.has('evt-1')).toBe(false);
  });

  it('matches by confidence filter', () => {
    const result = searchNodes(testNodes, parseSearchQuery('confidence:scriptural'));
    expect(result.has('evt-1')).toBe(true);
    expect(result.has('pol-1')).toBe(false); // traditional
  });

  it('matches by subtype filter', () => {
    const result = searchNodes(testNodes, parseSearchQuery('subtype:king'));
    expect(result.has('person-2')).toBe(true);
    expect(result.has('person-1')).toBe(false);
  });

  it('matches by time range (before)', () => {
    const result = searchNodes(testNodes, parseSearchQuery('before:-600'));
    expect(result.has('evt-1')).toBe(true);   // -1446
    expect(result.has('person-1')).toBe(true); // -1526
    expect(result.has('evt-2')).toBe(false);  // -586
    expect(result.has('period-1')).toBe(false); // -400
  });

  it('matches by time range (after)', () => {
    const result = searchNodes(testNodes, parseSearchQuery('after:-600'));
    expect(result.has('evt-2')).toBe(true);   // -586
    expect(result.has('evt-1')).toBe(false);  // -1446
  });

  it('excludes undated nodes from time range filters', () => {
    const result = searchNodes(testNodes, parseSearchQuery('before:0'));
    expect(result.has('theme-1')).toBe(false); // no time
  });

  it('AND logic: text + filter must both match', () => {
    const result = searchNodes(testNodes, parseSearchQuery('exodus kind:event'));
    expect(result.has('evt-1')).toBe(true);
    expect(result.has('person-1')).toBe(false); // has "exodus" in note? No. And kind is person.
  });

  it('matches exact phrase', () => {
    const result = searchNodes(testNodes, parseSearchQuery('"fall of jerusalem"'));
    expect(result.has('evt-2')).toBe(true);
    expect(result.has('evt-1')).toBe(false);
  });
});

// ─── applySearchAndFilters ───────────────────────────────────────────────────

describe('applySearchAndFilters', () => {
  it('returns empty set when nothing is active', () => {
    const dimmed = applySearchAndFilters(testDoc, null, []);
    expect(dimmed.size).toBe(0);
  });

  it('dims non-matching nodes when search is active', () => {
    const parsed = parseSearchQuery('kind:person');
    const dimmed = applySearchAndFilters(testDoc, parsed, []);
    // Only person-1 and person-2 should NOT be dimmed
    expect(dimmed.has('person-1')).toBe(false);
    expect(dimmed.has('person-2')).toBe(false);
    expect(dimmed.has('evt-1')).toBe(true);
    expect(dimmed.has('evt-2')).toBe(true);
  });

  it('dims nodes failing filter clauses', () => {
    const clauses = [{ field: 'confidence', op: '==', value: 'scriptural' }];
    const dimmed = applySearchAndFilters(testDoc, null, clauses);
    expect(dimmed.has('evt-1')).toBe(false);   // scriptural
    expect(dimmed.has('pol-1')).toBe(true);    // traditional
    expect(dimmed.has('period-1')).toBe(true); // inferred
  });

  it('dims nodes failing EITHER search or filter (AND logic)', () => {
    const parsed = parseSearchQuery('kind:event');
    const clauses = [{ field: 'confidence', op: '==', value: 'scriptural' }];
    const dimmed = applySearchAndFilters(testDoc, parsed, clauses);
    // evt-1: kind=event ✓, confidence=scriptural ✓ → NOT dimmed
    expect(dimmed.has('evt-1')).toBe(false);
    // evt-2: kind=event ✓, confidence=traditional ✗ → dimmed
    expect(dimmed.has('evt-2')).toBe(true);
    // person-1: kind=person ✗ → dimmed
    expect(dimmed.has('person-1')).toBe(true);
  });

  it('returns empty set when search is closed and no filters', () => {
    const dimmed = applySearchAndFilters(testDoc, null, []);
    expect(dimmed.size).toBe(0);
  });

  it('dims all when search matches nothing', () => {
    const parsed = parseSearchQuery('zzzznotfound');
    const dimmed = applySearchAndFilters(testDoc, parsed, []);
    expect(dimmed.size).toBe(testNodes.length);
  });
});


describe('duplicateNodesAndEdges', () => {
  function makeDoc() {
    return {
      nodes: [
        { id: 'evt-1', kind: 'event', label: 'Exodus', time: { derived: { start: -1446, end: -1446 }, confidence: 'approximate' }, source: ['Ex 12:41'] },
        { id: 'evt-2', kind: 'event', label: 'Jordan', time: { derived: { start: -1406, end: -1406 }, confidence: 'approximate' } },
        { id: 'person-1', kind: 'person', label: 'Moses', time: { derived: { start: -1526, end: -1406 }, confidence: 'approximate' }, roles: ['prophet'] },
      ],
      edges: [
        { id: 'edge-1', from: 'evt-1', to: 'evt-2', kind: 'precedes', confidence: 'certain' },
        { id: 'edge-2', from: 'person-1', to: 'evt-1', kind: 'teacher_of', confidence: 'certain' },
      ],
    };
  }

  it('duplicates two nodes with new sequential IDs and "(copy)" suffix', () => {
    const { newNodes } = duplicateNodesAndEdges(['evt-1', 'evt-2'], [], makeDoc());
    expect(newNodes.length).toBe(2);
    expect(newNodes[0].id).toBe('evt-3');
    expect(newNodes[0].label).toBe('Exodus (copy)');
    expect(newNodes[1].id).toBe('evt-4');
    expect(newNodes[1].label).toBe('Jordan (copy)');
  });

  it('duplicates explicitly selected edge with remapped endpoints', () => {
    const { newEdges } = duplicateNodesAndEdges(['evt-1', 'evt-2'], ['edge-1'], makeDoc());
    expect(newEdges.length).toBe(1);
    expect(newEdges[0].id).toBe('edge-3');
    expect(newEdges[0].from).toBe('evt-3');
    expect(newEdges[0].to).toBe('evt-4');
  });

  it('duplicates implicit edge when both endpoints are in selection', () => {
    const { newEdges } = duplicateNodesAndEdges(['evt-1', 'evt-2'], [], makeDoc());
    expect(newEdges.length).toBe(1);
    expect(newEdges[0].from).toBe('evt-3');
    expect(newEdges[0].to).toBe('evt-4');
  });

  it('keeps original endpoint when only one side is in selection', () => {
    const { newNodes, newEdges } = duplicateNodesAndEdges(['evt-1'], ['edge-2'], makeDoc());
    expect(newNodes[0].id).toBe('evt-3');
    expect(newEdges[0].from).toBe('person-1'); // not selected → stays
    expect(newEdges[0].to).toBe('evt-3');      // selected → remapped
  });

  it('does not duplicate implicit edge when only one endpoint is in selection', () => {
    const { newEdges } = duplicateNodesAndEdges(['evt-1'], [], makeDoc());
    expect(newEdges.length).toBe(0);
  });

  it('resets locked to false on copies', () => {
    const doc = {
      nodes: [{ id: 'evt-1', kind: 'event', label: 'Locked', locked: true, time: { derived: { start: -100, end: -100 }, confidence: 'exact' } }],
      edges: [],
    };
    const { newNodes } = duplicateNodesAndEdges(['evt-1'], [], doc);
    expect(newNodes[0].locked).toBe(false);
  });

  it('handles empty selection gracefully', () => {
    const { newNodes, newEdges } = duplicateNodesAndEdges([], [], makeDoc());
    expect(newNodes).toEqual([]);
    expect(newEdges).toEqual([]);
  });

  it('deep-clones nested objects', () => {
    const doc = makeDoc();
    const { newNodes } = duplicateNodesAndEdges(['person-1'], [], doc);
    const copy = newNodes[0];
    expect(copy.roles).toEqual(['prophet']);
    copy.roles.push('leader');
    expect(doc.nodes.find((n) => n.id === 'person-1').roles).toEqual(['prophet']);
  });
});
