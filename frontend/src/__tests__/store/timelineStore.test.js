import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useTimelineStore } from '../../store/timelineStore.js';

function makeDoc() {
    return {
        meta: { title: 'Test', author: 'a', schemaVersion: 1, version: 1, defaultChronology: 'thiele', yearRange: [-2000, 100] },
        nodes: [
            { id: 'evt-1', kind: 'event', label: 'Exodus', confidence: 'approximate', time: { derived: { start: -1446, end: -1446 } } },
            { id: 'evt-2', kind: 'event', label: 'Conquest', confidence: 'approximate', time: { derived: { start: -1406, end: -1406 } } },
            { id: 'person-1', kind: 'person', label: 'Moses', confidence: 'approximate', time: { derived: { start: -1526, end: -1406 } } },
            { id: 'person-2', kind: 'person', label: 'Joshua', confidence: 'exact', time: { derived: { start: -1490, end: -1400 } }, locked: true },
        ],
        edges: [
            { id: 'edge-1', from: 'evt-1', to: 'evt-2', kind: 'precedes', confidence: 'certain' },
            { id: 'edge-2', from: 'person-1', to: 'person-2', kind: 'teacher_of', confidence: 'certain' },
        ],
        display: { tracks: [{ id: 'track-1', label: 'Main', color: '#333', filter: "kind == 'event'", visible: true }] },
    };
}

// ─── Basic init ──────────────────────────────────────────────────────────────

describe('useTimelineStore', () => {
    it('initializes with null doc and empty selection', () => {
        const { result } = renderHook(() => useTimelineStore(null));
        expect(result.current.doc).toBeNull();
        expect(result.current.selection).toEqual({ nodeIds: [], edgeIds: [] });
        expect(result.current.dirty).toBe(false);
    });

    it('setDocument populates doc and clears selection', () => {
        const { result } = renderHook(() => useTimelineStore(null));
        const doc = makeDoc();
        act(() => result.current.setDocument(doc));
        expect(result.current.doc).toEqual(doc);
        expect(result.current.selection).toEqual({ nodeIds: [], edgeIds: [] });
        expect(result.current.dirty).toBe(false);
    });

    it('dispatch node.update changes the correct node field', () => {
        const { result } = renderHook(() => useTimelineStore(null));
        act(() => result.current.setDocument(makeDoc()));
        act(() => result.current.dispatch({ type: 'node.update', id: 'evt-1', fields: 'label', value: 'Exodus Event' }));
        const n1 = result.current.doc.nodes.find((n) => n.id === 'evt-1');
        expect(n1.label).toBe('Exodus Event');
        expect(result.current.dirty).toBe(true);
    });

    it('dispatch node.update with deep path', () => {
        const { result } = renderHook(() => useTimelineStore(null));
        act(() => result.current.setDocument(makeDoc()));
        act(() => result.current.dispatch({ type: 'node.update', id: 'evt-1', fields: 'time.derived.start', value: -1447 }));
        const n1 = result.current.doc.nodes.find((n) => n.id === 'evt-1');
        expect(n1.time.derived.start).toBe(-1447);
        expect(n1.time.derived.end).toBe(-1446);
    });

    it('dispatch edge.update changes the correct edge field', () => {
        const { result } = renderHook(() => useTimelineStore(null));
        act(() => result.current.setDocument(makeDoc()));
        act(() => result.current.dispatch({ type: 'edge.update', id: 'edge-1', fields: 'confidence', value: 'probable' }));
        const e1 = result.current.doc.edges.find((e) => e.id === 'edge-1');
        expect(e1.confidence).toBe('probable');
    });

    it('dispatch does not mutate the original doc object', () => {
        const { result } = renderHook(() => useTimelineStore(null));
        const doc = makeDoc();
        act(() => result.current.setDocument(doc));
        act(() => result.current.dispatch({ type: 'node.update', id: 'evt-1', fields: 'label', value: 'Changed' }));
        expect(doc.nodes[0].label).toBe('Exodus');
        expect(result.current.doc.nodes[0].label).toBe('Changed');
    });
});

// ─── Selection (new API) ─────────────────────────────────────────────────────

describe('selection', () => {
    let hook;
    beforeEach(() => {
        hook = renderHook(() => useTimelineStore(null));
        act(() => { hook.result.current.setDocument(makeDoc()); });
    });

    it('select sets nodeIds and edgeIds', () => {
        act(() => { hook.result.current.select(['evt-2'], []); });
        expect(hook.result.current.selection.nodeIds).toEqual(['evt-2']);
        expect(hook.result.current.selection.edgeIds).toEqual([]);
    });

    it('select node resolves selectedNode', () => {
        act(() => { hook.result.current.select(['evt-2'], []); });
        expect(hook.result.current.selectedNode?.label).toBe('Conquest');
        expect(hook.result.current.selectedEdge).toBeNull();
    });

    it('select edge resolves selectedEdge', () => {
        act(() => { hook.result.current.select([], ['edge-1']); });
        expect(hook.result.current.selectedEdge?.kind).toBe('precedes');
        expect(hook.result.current.selectedNode).toBeNull();
    });

    it('selectedNode is null when 2+ nodes selected', () => {
        act(() => { hook.result.current.select(['evt-1', 'evt-2'], []); });
        expect(hook.result.current.selectedNode).toBeNull();
        expect(hook.result.current.selectedNodes.length).toBe(2);
    });

    it('selectedNode is null when selection id doesn\'t exist', () => {
        act(() => { hook.result.current.select(['nonexistent'], []); });
        expect(hook.result.current.selectedNode).toBeNull();
        expect(hook.result.current.selectedNodes).toEqual([]);
    });

    it('clearSelection empties both arrays', () => {
        act(() => { hook.result.current.select(['evt-1'], ['edge-1']); });
        act(() => { hook.result.current.clearSelection(); });
        expect(hook.result.current.selection.nodeIds).toEqual([]);
        expect(hook.result.current.selection.edgeIds).toEqual([]);
    });

    it('toggleSelectNode adds and removes', () => {
        act(() => { hook.result.current.toggleSelectNode('evt-1'); });
        expect(hook.result.current.selection.nodeIds).toEqual(['evt-1']);
        act(() => { hook.result.current.toggleSelectNode('evt-1'); });
        expect(hook.result.current.selection.nodeIds).toEqual([]);
    });

    it('toggleSelectEdge adds and removes', () => {
        act(() => { hook.result.current.toggleSelectEdge('edge-1'); });
        expect(hook.result.current.selection.edgeIds).toEqual(['edge-1']);
        act(() => { hook.result.current.toggleSelectEdge('edge-1'); });
        expect(hook.result.current.selection.edgeIds).toEqual([]);
    });

    it('selectAllVisible sets all provided IDs', () => {
        act(() => { hook.result.current.selectAllVisible(['evt-1', 'evt-2', 'person-1']); });
        expect(hook.result.current.selection.nodeIds).toEqual(['evt-1', 'evt-2', 'person-1']);
    });
});

// ─── node.create / edge.create ──────────────────────────────────────────────

describe('node.create', () => {
    it('adds a node to doc.nodes', () => {
        const { result } = renderHook(() => useTimelineStore(makeDoc()));
        const initialCount = result.current.doc.nodes.length;
        const node = { id: 'evt-99', kind: 'event', label: 'Test', time: { derived: { start: -1446, end: -1446 }, confidence: 'undated' } };
        act(() => { result.current.dispatch({ type: 'node.create', node }); });
        expect(result.current.doc.nodes).toHaveLength(initialCount + 1);
    });

    it('sets dirty to true', () => {
        const { result } = renderHook(() => useTimelineStore(makeDoc()));
        expect(result.current.dirty).toBe(false);
        act(() => { result.current.dispatch({ type: 'node.create', node: { id: 'x', kind: 'event', label: 'X' } }); });
        expect(result.current.dirty).toBe(true);
    });
});

describe('edge.create', () => {
    it('appends edge to doc.edges', () => {
        const { result } = renderHook(() => useTimelineStore(makeDoc()));
        const before = result.current.doc.edges.length;
        const edge = { id: 'edge-99', from: 'evt-1', to: 'evt-2', kind: 'precedes', confidence: 'probable' };
        act(() => { result.current.dispatch({ type: 'edge.create', edge }); });
        expect(result.current.doc.edges).toHaveLength(before + 1);
        expect(result.current.dirty).toBe(true);
    });
});

// ─── Track commands ──────────────────────────────────────────────────────────

describe('track commands', () => {
    it('track.add appends to display.tracks', () => {
        const { result } = renderHook(() => useTimelineStore(makeDoc()));
        const track = { id: 'track-2', label: 'Kings', color: '#fff', filter: '', visible: true };
        act(() => { result.current.dispatch({ type: 'track.add', track }); });
        expect(result.current.doc.display.tracks).toHaveLength(2);
    });

    it('track.remove deletes by id', () => {
        const { result } = renderHook(() => useTimelineStore(makeDoc()));
        act(() => { result.current.dispatch({ type: 'track.remove', id: 'track-1' }); });
        expect(result.current.doc.display.tracks).toHaveLength(0);
    });

    it('track.update patches fields', () => {
        const { result } = renderHook(() => useTimelineStore(makeDoc()));
        act(() => { result.current.dispatch({ type: 'track.update', id: 'track-1', patch: { visible: false } }); });
        expect(result.current.doc.display.tracks[0].visible).toBe(false);
    });
});

// ─── Undo/Redo ───────────────────────────────────────────────────────────────

describe('Undo/Redo', () => {
    let hook;
    beforeEach(() => {
        hook = renderHook(() => useTimelineStore(null));
        act(() => { hook.result.current.setDocument(makeDoc()); });
    });

    it('node.create then undo removes the node', () => {
        const node = { id: 'evt-3', kind: 'event', label: 'New', time: { derived: { start: -1400, end: -1400 }, confidence: 'undated' } };
        act(() => { hook.result.current.dispatch({ type: 'node.create', node }); });
        expect(hook.result.current.doc.nodes).toHaveLength(5);
        act(() => { hook.result.current.undo(); });
        expect(hook.result.current.doc.nodes).toHaveLength(4);
        expect(hook.result.current.doc.nodes.find((n) => n.id === 'evt-3')).toBeUndefined();
    });

    it('node.create then undo then redo restores', () => {
        const node = { id: 'evt-3', kind: 'event', label: 'New', time: { derived: { start: -1400, end: -1400 }, confidence: 'undated' } };
        act(() => { hook.result.current.dispatch({ type: 'node.create', node }); });
        act(() => { hook.result.current.undo(); });
        act(() => { hook.result.current.redo(); });
        expect(hook.result.current.doc.nodes.find((n) => n.id === 'evt-3')).toBeDefined();
    });

    it('node.update then undo reverts the field', () => {
        act(() => { hook.result.current.dispatch({ type: 'node.update', id: 'evt-1', fields: 'label', value: 'Moses Leads' }); });
        expect(hook.result.current.doc.nodes[0].label).toBe('Moses Leads');
        act(() => { hook.result.current.undo(); });
        expect(hook.result.current.doc.nodes[0].label).toBe('Exodus');
    });

    it('edge.update then undo reverts the field', () => {
        act(() => { hook.result.current.dispatch({ type: 'edge.update', id: 'edge-1', fields: 'confidence', value: 'speculative' }); });
        expect(hook.result.current.doc.edges[0].confidence).toBe('speculative');
        act(() => { hook.result.current.undo(); });
        expect(hook.result.current.doc.edges[0].confidence).toBe('certain');
    });

    it('node.remove then undo restores node and its edges', () => {
        act(() => { hook.result.current.dispatch({ type: 'node.remove', id: 'evt-1' }); });
        expect(hook.result.current.doc.nodes).toHaveLength(3);
        expect(hook.result.current.doc.edges).toHaveLength(1); // edge-2 remains
        act(() => { hook.result.current.undo(); });
        expect(hook.result.current.doc.nodes).toHaveLength(4);
        expect(hook.result.current.doc.edges).toHaveLength(2);
    });

    it('track.add then undo removes the track', () => {
        const track = { id: 'track-2', label: 'Kings', color: '#666', filter: '', visible: true };
        act(() => { hook.result.current.dispatch({ type: 'track.add', track }); });
        expect(hook.result.current.doc.display.tracks).toHaveLength(2);
        act(() => { hook.result.current.undo(); });
        expect(hook.result.current.doc.display.tracks).toHaveLength(1);
    });

    it('canUndo and canRedo reflect stack state', () => {
        expect(hook.result.current.canUndo).toBe(false);
        expect(hook.result.current.canRedo).toBe(false);
        const node = { id: 'evt-9', kind: 'event', label: 'X', time: { derived: { start: 0, end: 0 }, confidence: 'undated' } };
        act(() => { hook.result.current.dispatch({ type: 'node.create', node }); });
        expect(hook.result.current.canUndo).toBe(true);
        act(() => { hook.result.current.undo(); });
        expect(hook.result.current.canUndo).toBe(false);
        expect(hook.result.current.canRedo).toBe(true);
    });

    it('setDocument clears both stacks', () => {
        const node = { id: 'evt-9', kind: 'event', label: 'X', time: { derived: { start: 0, end: 0 }, confidence: 'undated' } };
        act(() => { hook.result.current.dispatch({ type: 'node.create', node }); });
        expect(hook.result.current.canUndo).toBe(true);
        act(() => { hook.result.current.setDocument(makeDoc()); });
        expect(hook.result.current.canUndo).toBe(false);
        expect(hook.result.current.canRedo).toBe(false);
    });

    it('dirty is true after dispatch, true after undo', () => {
        const node = { id: 'evt-9', kind: 'event', label: 'X', time: { derived: { start: 0, end: 0 }, confidence: 'undated' } };
        act(() => { hook.result.current.dispatch({ type: 'node.create', node }); });
        expect(hook.result.current.dirty).toBe(true);
        act(() => { hook.result.current.undo(); });
        expect(hook.result.current.dirty).toBe(true);
    });

    it('markSaved clears dirty', () => {
        const node = { id: 'evt-9', kind: 'event', label: 'X', time: { derived: { start: 0, end: 0 }, confidence: 'undated' } };
        act(() => { hook.result.current.dispatch({ type: 'node.create', node }); });
        expect(hook.result.current.dirty).toBe(true);
        act(() => { hook.result.current.markSaved(); });
        expect(hook.result.current.dirty).toBe(false);
    });
});

// ─── Coalescing ──────────────────────────────────────────────────────────────

describe('Coalescing', () => {
    let hook;
    beforeEach(() => {
        hook = renderHook(() => useTimelineStore(null));
        act(() => { hook.result.current.setDocument(makeDoc()); });
    });

    it('3 rapid node.update to same field = 1 undo step', () => {
        act(() => { hook.result.current.dispatch({ type: 'node.update', id: 'evt-1', fields: 'label', value: 'E' }); });
        act(() => { hook.result.current.dispatch({ type: 'node.update', id: 'evt-1', fields: 'label', value: 'Ex' }); });
        act(() => { hook.result.current.dispatch({ type: 'node.update', id: 'evt-1', fields: 'label', value: 'Exo' }); });
        expect(hook.result.current.doc.nodes[0].label).toBe('Exo');
        act(() => { hook.result.current.undo(); });
        expect(hook.result.current.doc.nodes[0].label).toBe('Exodus');
        expect(hook.result.current.canUndo).toBe(false);
    });

    it('edits to different fields are NOT coalesced', () => {
        act(() => { hook.result.current.dispatch({ type: 'node.update', id: 'evt-1', fields: 'label', value: 'Changed' }); });
        act(() => { hook.result.current.dispatch({ type: 'node.update', id: 'evt-1', fields: 'note', value: 'A note' }); });
        act(() => { hook.result.current.undo(); });
        expect(hook.result.current.doc.nodes[0].note).toBeUndefined();
        expect(hook.result.current.doc.nodes[0].label).toBe('Changed');
        act(() => { hook.result.current.undo(); });
        expect(hook.result.current.doc.nodes[0].label).toBe('Exodus');
    });

    it('edits to different nodes are NOT coalesced', () => {
        act(() => { hook.result.current.dispatch({ type: 'node.update', id: 'evt-1', fields: 'label', value: 'A' }); });
        act(() => { hook.result.current.dispatch({ type: 'node.update', id: 'evt-2', fields: 'label', value: 'B' }); });
        act(() => { hook.result.current.undo(); });
        expect(hook.result.current.doc.nodes[1].label).toBe('Conquest');
        expect(hook.result.current.doc.nodes[0].label).toBe('A');
    });
});

// ─── Stack limit ─────────────────────────────────────────────────────────────

describe('Stack limit', () => {
    it('201st operation evicts the 1st', () => {
        const hook = renderHook(() => useTimelineStore(null));
        act(() => { hook.result.current.setDocument(makeDoc()); });
        for (let i = 0; i < 201; i++) {
            const node = { id: `evt-${i + 100}`, kind: 'event', label: `N${i}`, time: { derived: { start: i, end: i }, confidence: 'undated' } };
            act(() => { hook.result.current.dispatch({ type: 'node.create', node }); });
        }
        for (let i = 0; i < 200; i++) {
            act(() => { hook.result.current.undo(); });
        }
        expect(hook.result.current.doc.nodes.find((n) => n.id === 'evt-100')).toBeDefined();
        expect(hook.result.current.doc.nodes.find((n) => n.id === 'evt-300')).toBeUndefined();
        expect(hook.result.current.canUndo).toBe(false);
    });
});

// ─── Phase 10: Batch commands ────────────────────────────────────────────────

describe('batch.update', () => {
    let hook;
    beforeEach(() => {
        hook = renderHook(() => useTimelineStore(null));
        act(() => { hook.result.current.setDocument(makeDoc()); });
    });

    it('applies value to all selected nodes', () => {
        act(() => {
            hook.result.current.dispatch({ type: 'batch.update', nodeIds: ['evt-1', 'evt-2', 'person-1'], edgeIds: [], path: 'confidence', value: 'scriptural' });
        });
        expect(hook.result.current.doc.nodes.find((n) => n.id === 'evt-1').confidence).toBe('scriptural');
        expect(hook.result.current.doc.nodes.find((n) => n.id === 'evt-2').confidence).toBe('scriptural');
        expect(hook.result.current.doc.nodes.find((n) => n.id === 'person-1').confidence).toBe('scriptural');
        expect(hook.result.current.doc.nodes.find((n) => n.id === 'person-2').confidence).toBe('exact');
    });

    it('undo restores original values', () => {
        act(() => {
            hook.result.current.dispatch({ type: 'batch.update', nodeIds: ['evt-1', 'evt-2'], edgeIds: [], path: 'confidence', value: 'scriptural' });
        });
        expect(hook.result.current.doc.nodes.find((n) => n.id === 'evt-1').confidence).toBe('scriptural');
        act(() => { hook.result.current.undo(); });
        expect(hook.result.current.doc.nodes.find((n) => n.id === 'evt-1').confidence).toBe('approximate');
        expect(hook.result.current.doc.nodes.find((n) => n.id === 'evt-2').confidence).toBe('approximate');
    });

    it('applies to edges when edgeIds provided', () => {
        act(() => {
            hook.result.current.dispatch({ type: 'batch.update', nodeIds: [], edgeIds: ['edge-1', 'edge-2'], path: 'confidence', value: 'speculative' });
        });
        expect(hook.result.current.doc.edges.find((e) => e.id === 'edge-1').confidence).toBe('speculative');
        expect(hook.result.current.doc.edges.find((e) => e.id === 'edge-2').confidence).toBe('speculative');
    });
});

describe('batch.remove', () => {
    let hook;
    beforeEach(() => {
        hook = renderHook(() => useTimelineStore(null));
        act(() => { hook.result.current.setDocument(makeDoc()); });
    });

    it('removes selected nodes and cascading edges', () => {
        act(() => { hook.result.current.dispatch({ type: 'batch.remove', nodeIds: ['evt-1'], edgeIds: [] }); });
        expect(hook.result.current.doc.nodes.find((n) => n.id === 'evt-1')).toBeUndefined();
        expect(hook.result.current.doc.edges.find((e) => e.id === 'edge-1')).toBeUndefined();
        expect(hook.result.current.doc.edges.find((e) => e.id === 'edge-2')).toBeDefined();
    });

    it('undo restores nodes and edges', () => {
        const nodeCount = hook.result.current.doc.nodes.length;
        const edgeCount = hook.result.current.doc.edges.length;
        act(() => { hook.result.current.dispatch({ type: 'batch.remove', nodeIds: ['evt-1'], edgeIds: [] }); });
        expect(hook.result.current.doc.nodes.length).toBe(nodeCount - 1);
        expect(hook.result.current.doc.edges.length).toBe(edgeCount - 1);
        act(() => { hook.result.current.undo(); });
        expect(hook.result.current.doc.nodes.length).toBe(nodeCount);
        expect(hook.result.current.doc.edges.length).toBe(edgeCount);
    });

    it('removes explicitly selected edges', () => {
        act(() => { hook.result.current.dispatch({ type: 'batch.remove', nodeIds: [], edgeIds: ['edge-1'] }); });
        expect(hook.result.current.doc.edges.find((e) => e.id === 'edge-1')).toBeUndefined();
        expect(hook.result.current.doc.edges.length).toBe(1);
    });
});

describe('batch.duplicate', () => {
    let hook;
    beforeEach(() => {
        hook = renderHook(() => useTimelineStore(null));
        act(() => { hook.result.current.setDocument(makeDoc()); });
    });

    it('creates copies with new IDs', () => {
        const newNodes = [{ id: 'evt-99', kind: 'event', label: 'Exodus (copy)', time: { derived: { start: -1446, end: -1446 }, confidence: 'approximate' } }];
        act(() => { hook.result.current.dispatch({ type: 'batch.duplicate', newNodes, newEdges: [] }); });
        expect(hook.result.current.doc.nodes.find((n) => n.id === 'evt-99')).toBeDefined();
    });

    it('undo removes the duplicated items', () => {
        const newNodes = [{ id: 'evt-99', kind: 'event', label: 'Copy', time: { derived: { start: -100, end: -100 }, confidence: 'undated' } }];
        const newEdges = [{ id: 'edge-99', from: 'evt-99', to: 'evt-1', kind: 'precedes', confidence: 'speculative' }];
        act(() => { hook.result.current.dispatch({ type: 'batch.duplicate', newNodes, newEdges }); });
        expect(hook.result.current.doc.nodes.length).toBe(5);
        expect(hook.result.current.doc.edges.length).toBe(3);
        act(() => { hook.result.current.undo(); });
        expect(hook.result.current.doc.nodes.length).toBe(4);
        expect(hook.result.current.doc.edges.length).toBe(2);
    });
});

describe('batch.toggleLock', () => {
    let hook;
    beforeEach(() => {
        hook = renderHook(() => useTimelineStore(null));
        act(() => { hook.result.current.setDocument(makeDoc()); });
    });

    it('locks all selected nodes', () => {
        act(() => { hook.result.current.dispatch({ type: 'batch.toggleLock', nodeIds: ['evt-1', 'evt-2'], edgeIds: [], locked: true }); });
        expect(hook.result.current.doc.nodes.find((n) => n.id === 'evt-1').locked).toBe(true);
        expect(hook.result.current.doc.nodes.find((n) => n.id === 'evt-2').locked).toBe(true);
        expect(hook.result.current.doc.nodes.find((n) => n.id === 'person-1').locked).toBeFalsy();
    });

    it('unlocks a locked node', () => {
        act(() => { hook.result.current.dispatch({ type: 'batch.toggleLock', nodeIds: ['person-2'], edgeIds: [], locked: false }); });
        expect(hook.result.current.doc.nodes.find((n) => n.id === 'person-2').locked).toBe(false);
    });

    it('undo flips back', () => {
        act(() => { hook.result.current.dispatch({ type: 'batch.toggleLock', nodeIds: ['evt-1'], edgeIds: [], locked: true }); });
        expect(hook.result.current.doc.nodes.find((n) => n.id === 'evt-1').locked).toBe(true);
        act(() => { hook.result.current.undo(); });
        expect(hook.result.current.doc.nodes.find((n) => n.id === 'evt-1').locked).toBeFalsy();
    });
});

// ─── Selection history ───────────────────────────────────────────────────────

describe('selection history', () => {
    beforeEach(() => { vi.useFakeTimers(); });
    afterEach(() => { vi.useRealTimers(); });

    it('historyBack restores previous selection', () => {
        const hook = renderHook(() => useTimelineStore(null));
        act(() => { hook.result.current.setDocument(makeDoc()); });

        act(() => { hook.result.current.select(['evt-1'], []); });
        act(() => { vi.advanceTimersByTime(350); });

        act(() => { hook.result.current.select(['evt-2'], []); });
        act(() => { vi.advanceTimersByTime(350); });

        expect(hook.result.current.selection.nodeIds).toEqual(['evt-2']);

        act(() => { hook.result.current.historyBack(); });
        expect(hook.result.current.selection.nodeIds).toEqual(['evt-1']);
    });

    it('setDocument clears history', () => {
        const hook = renderHook(() => useTimelineStore(null));
        act(() => { hook.result.current.setDocument(makeDoc()); });
        act(() => { hook.result.current.select(['evt-1'], []); });
        act(() => { vi.advanceTimersByTime(350); });
        act(() => { hook.result.current.setDocument(makeDoc()); });
        expect(hook.result.current.selection.nodeIds).toEqual([]);
        expect(hook.result.current.canHistoryBack).toBe(false);
    });
});
