import { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import { validateDocument } from '../utils/semanticValidation.js';


// ─── Path helpers ────────────────────────────────────────────────────────────

function setByPath(obj, path, value) {
    const keys = path.split('.');
    const clone = { ...obj };
    let cur = clone;
    for (let i = 0; i < keys.length - 1; i++) {
        if (cur[keys[i]] == null) cur[keys[i]] = {};
        cur[keys[i]] = { ...cur[keys[i]] };
        cur = cur[keys[i]];
    }
    cur[keys[keys.length - 1]] = value;
    return clone;
}

function getByPath(obj, path) {
    const keys = path.split('.');
    let cur = obj;
    for (const k of keys) {
        if (cur == null) return undefined;
        cur = cur[k];
    }
    return cur;
}

// ─── Command application ─────────────────────────────────────────────────────

function applyCommand(doc, command) {
    switch (command.type) {
        case 'importPartial': {
            const { nodes, edges } = command;
            const existingNodeIds = new Set(doc.nodes.map((n) => n.id));
            const existingEdgeIds = new Set(doc.edges.map((e) => e.id));

            // Insert new nodes, overwrite existing by ID
            const updatedNodes = doc.nodes.map((n) => {
                const incoming = nodes.find((i) => i.id === n.id);
                return incoming ? { ...incoming } : n;
            });
            for (const n of nodes) {
                if (!existingNodeIds.has(n.id)) updatedNodes.push(n);
            }

            // Insert new edges, overwrite existing by ID
            const updatedEdges = doc.edges.map((e) => {
                const incoming = edges.find((i) => i.id === e.id);
                return incoming ? { ...incoming } : e;
            });
            for (const e of edges) {
                if (!existingEdgeIds.has(e.id)) updatedEdges.push(e);
            }

            return { ...doc, nodes: updatedNodes, edges: updatedEdges };
        }
        case 'importPartialUndo': {
            const removeNodeIds = new Set(command.nodes.filter((n) => n.__remove).map((n) => n.id));
            const removeEdgeIds = new Set(command.edges.filter((e) => e.__remove).map((e) => e.id));
            const restoreNodes = command.nodes.filter((n) => !n.__remove);
            const restoreEdges = command.edges.filter((e) => !e.__remove);
            const restoreNodeIds = new Set(restoreNodes.map((n) => n.id));
            const restoreEdgeIds = new Set(restoreEdges.map((e) => e.id));

            const nodes = doc.nodes
            .filter((n) => !removeNodeIds.has(n.id))
            .map((n) => restoreNodeIds.has(n.id) ? restoreNodes.find((r) => r.id === n.id) : n);
            const edges = doc.edges
            .filter((e) => !removeEdgeIds.has(e.id))
            .map((e) => restoreEdgeIds.has(e.id) ? restoreEdges.find((r) => r.id === e.id) : e);

            return { ...doc, nodes, edges };
        }
        case 'node.update': {
            const nodes = doc.nodes.map((n) =>
            n.id === command.id ? setByPath(n, command.fields, command.value) : n
            );
            return { ...doc, nodes };
        }
        case 'edge.update': {
            const edges = doc.edges.map((e) =>
            e.id === command.id ? setByPath(e, command.fields, command.value) : e
            );
            return { ...doc, edges };
        }
        case 'node.create': {
            return { ...doc, nodes: [...doc.nodes, command.node] };
        }
        case 'edge.create': {
            return { ...doc, edges: [...doc.edges, command.edge] };
        }
        case 'node.remove': {
            const nodes = doc.nodes.filter((n) => n.id !== command.id);
            const edges = doc.edges.filter(
                (e) => e.from !== command.id && e.to !== command.id
            );
            return { ...doc, nodes, edges };
        }
        case 'edge.remove': {
            const edges = doc.edges.filter((e) => e.id !== command.id);
            return { ...doc, edges };
        }
        case 'node.restore': {
            const nodes = [...doc.nodes, command.node];
            const edges = [...doc.edges, ...(command.edges || [])];
            return { ...doc, nodes, edges };
        }
        case 'track.add': {
            const tracks = [...(doc.display?.tracks || []), command.track];
            return { ...doc, display: { ...(doc.display || {}), tracks } };
        }
        case 'track.remove': {
            const tracks = (doc.display?.tracks || []).filter((t) => t.id !== command.id);
            return { ...doc, display: { ...(doc.display || {}), tracks } };
        }
        case 'track.update': {
            const tracks = (doc.display?.tracks || []).map((t) =>
            t.id === command.id ? { ...t, ...command.patch } : t
            );
            return { ...doc, display: { ...(doc.display || {}), tracks } };
        }

        // ─── Phase 10: Batch commands ─────────────────────────────────────

        case 'batch.update': {
            const nodeSet = new Set(command.nodeIds || []);
            const edgeSet = new Set(command.edgeIds || []);
            const nodes = nodeSet.size
            ? doc.nodes.map((n) => {
                if (!nodeSet.has(n.id)) return n;
                const val = command.oldPatches
                ? command.oldPatches.find(p => p.id === n.id)?.oldValue
                : command.value;
                return setByPath(n, command.path, val);
            })
            : doc.nodes;
            const edges = edgeSet.size
            ? doc.edges.map((e) => {
                if (!edgeSet.has(e.id)) return e;
                const val = command.oldPatches
                ? command.oldPatches.find(p => p.id === e.id)?.oldValue
                : command.value;
                return setByPath(e, command.path, val);
            })
            : doc.edges;
            return { ...doc, nodes, edges };
        }
        case 'batch.remove': {
            const nodeSet = new Set(command.nodeIds || []);
            const edgeSet = new Set(command.edgeIds || []);
            const removedEdgeIds = new Set();
            for (const e of doc.edges) {
                if (nodeSet.has(e.from) || nodeSet.has(e.to) || edgeSet.has(e.id)) {
                    removedEdgeIds.add(e.id);
                }
            }
            const nodes = nodeSet.size ? doc.nodes.filter((n) => !nodeSet.has(n.id)) : doc.nodes;
            const edges = doc.edges.filter((e) => !removedEdgeIds.has(e.id));
            return { ...doc, nodes, edges };
        }
        case 'batch.restore': {
            const nodes = [...doc.nodes, ...(command.nodes || [])];
            const edges = [...doc.edges, ...(command.edges || [])];
            return { ...doc, nodes, edges };
        }
        case 'batch.duplicate': {
            const nodes = [...doc.nodes, ...(command.newNodes || [])];
            const edges = [...doc.edges, ...(command.newEdges || [])];
            return { ...doc, nodes, edges };
        }
        case 'batch.toggleLock': {
            const nodeSet = new Set(command.nodeIds || []);
            const edgeSet = new Set(command.edgeIds || []);
            const nodes = nodeSet.size
            ? doc.nodes.map((n) => nodeSet.has(n.id) ? { ...n, locked: command.locked } : n)
            : doc.nodes;
            const edges = edgeSet.size
            ? doc.edges.map((e) => edgeSet.has(e.id) ? { ...e, locked: command.locked } : e)
            : doc.edges;
            return { ...doc, nodes, edges };
        }

        default:
            return doc;
    }
}

// ─── Inverse computation ─────────────────────────────────────────────────────

function buildInverse(command, doc) {
    switch (command.type) {
        case 'importPartial': {
            const nodeIds = (command.nodes || []).map((n) => n.id);
            const edgeIds = (command.edges || []).map((e) => e.id);
            const oldNodes = doc.nodes.filter((n) => nodeIds.includes(n.id));
            const oldEdges = doc.edges.filter((e) => edgeIds.includes(e.id));
            const removedNodes = (command.nodes || []).filter((n) => !doc.nodes.some((d) => d.id === n.id));
            const removedEdges = (command.edges || []).filter((e) => !doc.edges.some((d) => d.id === e.id));
            return { type: 'importPartialUndo', nodes: [...oldNodes, ...removedNodes.map((n) => ({ ...n, __remove: true }))], edges: [...oldEdges, ...removedEdges.map((e) => ({ ...e, __remove: true }))] };
        }
        case 'node.create':
            return { type: 'node.remove', id: command.node.id };

        case 'node.remove': {
            const node = doc.nodes.find((n) => n.id === command.id);
            const edges = doc.edges.filter(
                (e) => e.from === command.id || e.to === command.id
            );
            return { type: 'node.restore', node, edges };
        }

        case 'edge.create':
            return { type: 'edge.remove', id: command.edge.id };

        case 'edge.remove': {
            const edge = doc.edges.find((e) => e.id === command.id);
            return { type: 'edge.create', edge };
        }

        case 'node.update': {
            const node = doc.nodes.find((n) => n.id === command.id);
            const oldValue = node ? getByPath(node, command.fields) : undefined;
            return { type: 'node.update', id: command.id, fields: command.fields, value: oldValue };
        }

        case 'edge.update': {
            const edge = doc.edges.find((e) => e.id === command.id);
            const oldValue = edge ? getByPath(edge, command.fields) : undefined;
            return { type: 'edge.update', id: command.id, fields: command.fields, value: oldValue };
        }

        case 'track.add':
            return { type: 'track.remove', id: command.track.id };

        case 'track.remove': {
            const track = (doc.display?.tracks || []).find((t) => t.id === command.id);
            return { type: 'track.add', track };
        }

        case 'track.update': {
            const track = (doc.display?.tracks || []).find((t) => t.id === command.id);
            const oldPatch = {};
            if (track) {
                for (const key of Object.keys(command.patch)) {
                    oldPatch[key] = track[key];
                }
            }
            return { type: 'track.update', id: command.id, patch: oldPatch };
        }

        // ─── Phase 10: Batch inverses ─────────────────────────────────────

        case 'batch.update': {
            const nodeSet = new Set(command.nodeIds || []);
            const edgeSet = new Set(command.edgeIds || []);
            const oldPatches = [];
            if (nodeSet.size) {
                for (const n of doc.nodes) {
                    if (nodeSet.has(n.id)) {
                        oldPatches.push({ id: n.id, type: 'node', oldValue: getByPath(n, command.path) });
                    }
                }
            }
            if (edgeSet.size) {
                for (const e of doc.edges) {
                    if (edgeSet.has(e.id)) {
                        oldPatches.push({ id: e.id, type: 'edge', oldValue: getByPath(e, command.path) });
                    }
                }
            }
            return { type: 'batch.update', nodeIds: command.nodeIds, edgeIds: command.edgeIds, path: command.path, oldPatches };
        }

        case 'batch.remove': {
            const nodeSet = new Set(command.nodeIds || []);
            const edgeSet = new Set(command.edgeIds || []);
            const removedNodes = doc.nodes.filter((n) => nodeSet.has(n.id));
            const removedEdges = doc.edges.filter(
                (e) => nodeSet.has(e.from) || nodeSet.has(e.to) || edgeSet.has(e.id)
            );
            return { type: 'batch.restore', nodes: removedNodes, edges: removedEdges };
        }

        case 'batch.duplicate': {
            const newNodeIds = (command.newNodes || []).map((n) => n.id);
            const newEdgeIds = (command.newEdges || []).map((e) => e.id);
            return { type: 'batch.remove', nodeIds: newNodeIds, edgeIds: newEdgeIds };
        }

        case 'batch.toggleLock':
            return { type: 'batch.toggleLock', nodeIds: command.nodeIds, edgeIds: command.edgeIds, locked: !command.locked };

        default:
            return null;
    }
}

// ─── Coalescing ──────────────────────────────────────────────────────────────

const MAX_STACK = 200;
const COALESCE_WINDOW = 500;

function shouldCoalesce(lastEntry, command) {
    if (!lastEntry) return false;
    if (command.type !== 'node.update' && command.type !== 'edge.update') return false;
    if (lastEntry.command.type !== command.type) return false;
    if (lastEntry.command.id !== command.id) return false;
    if (lastEntry.command.fields !== command.fields) return false;
    return Date.now() - lastEntry.timestamp <= COALESCE_WINDOW;
}

// ─── Selection History ───────────────────────────────────────────────────────

const MAX_HISTORY = 50;
const HISTORY_DEBOUNCE = 300;

// ─── Hook ────────────────────────────────────────────────────────────────────

export function useTimelineStore(initialDoc) {
    const [doc, setDoc] = useState(initialDoc);
    const [selection, setSelection] = useState({ nodeIds: [], edgeIds: [] });
    const [dirty, setDirty] = useState(false);
    const [stackVersion, setStackVersion] = useState(0);
    const [searchOpen, setSearchOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [activeFilters, setActiveFilters] = useState([]);
    const [warnings, setWarnings] = useState([]);
    const [view, setViewState] = useState('editor');
    const [selectionHistoryIndex, setSelectionHistoryIndex] = useState(-1);

    const docRef = useRef(doc);
    const undoStackRef = useRef([]);
    const redoStackRef = useRef([]);
    const selectionHistoryRef = useRef([]);
    const historyTimerRef = useRef(null);
    const selectionHistoryIndexRef = useRef(-1);

    // Keep ref in sync for synchronous reads inside dispatch
    docRef.current = doc;

    // Debounced semantic validation (500ms after last doc change)
    useEffect(() => {
        if (!doc?.nodes?.length) { setWarnings([]); return; }
        const timer = setTimeout(() => {
            setWarnings(validateDocument(doc));
        }, 500);
        return () => clearTimeout(timer);
    }, [doc]);

    // ─── Selection history push (debounced) ─────────────────────────────────

    function pushHistory(nodeIds, edgeIds, scrollX, scrollY) {
        const current = selectionHistoryRef.current;
        const last = current[current.length - 1];
        if (last &&
            JSON.stringify(last.nodeIds) === JSON.stringify(nodeIds) &&
            JSON.stringify(last.edgeIds) === JSON.stringify(edgeIds)) {
            return;
            }
            if (selectionHistoryIndexRef.current < current.length - 1) {
                selectionHistoryRef.current = current.slice(0, selectionHistoryIndexRef.current + 1);
            }
            selectionHistoryRef.current.push({ nodeIds, edgeIds, scrollX, scrollY });
        if (selectionHistoryRef.current.length > MAX_HISTORY) {
            selectionHistoryRef.current.shift();
        }
        selectionHistoryIndexRef.current = selectionHistoryRef.current.length - 1;
        setSelectionHistoryIndex(selectionHistoryIndexRef.current);
    }

    // ─── Selection API ──────────────────────────────────────────────────────

    const select = useCallback((nodeIds = [], edgeIds = [], scrollX, scrollY) => {
        setSelection({ nodeIds, edgeIds });
        // Debounced history push
        if (historyTimerRef.current) clearTimeout(historyTimerRef.current);
        historyTimerRef.current = setTimeout(() => {
            pushHistory(nodeIds, edgeIds, scrollX, scrollY);
        }, HISTORY_DEBOUNCE);
    }, []);

    const toggleSelectNode = useCallback((id) => {
        setSelection((prev) => {
            const nodeIds = prev.nodeIds.includes(id)
            ? prev.nodeIds.filter((x) => x !== id)
            : [...prev.nodeIds, id];
            // Debounced history push
            if (historyTimerRef.current) clearTimeout(historyTimerRef.current);
            historyTimerRef.current = setTimeout(() => {
                pushHistory(nodeIds, prev.edgeIds);
            }, HISTORY_DEBOUNCE);
            return { nodeIds, edgeIds: prev.edgeIds };
        });
    }, []);

    const toggleSelectEdge = useCallback((id) => {
        setSelection((prev) => {
            const edgeIds = prev.edgeIds.includes(id)
            ? prev.edgeIds.filter((x) => x !== id)
            : [...prev.edgeIds, id];
            if (historyTimerRef.current) clearTimeout(historyTimerRef.current);
            historyTimerRef.current = setTimeout(() => {
                pushHistory(prev.nodeIds, edgeIds);
            }, HISTORY_DEBOUNCE);
            return { nodeIds: prev.nodeIds, edgeIds };
        });
    }, []);

    const selectAllVisible = useCallback((visibleNodeIds) => {
        setSelection({ nodeIds: visibleNodeIds, edgeIds: [] });
        if (historyTimerRef.current) clearTimeout(historyTimerRef.current);
        historyTimerRef.current = setTimeout(() => {
            pushHistory(visibleNodeIds, []);
        }, HISTORY_DEBOUNCE);
    }, []);

    const clearSelection = useCallback(() => {
        setSelection({ nodeIds: [], edgeIds: [] });
    }, []);

    // ─── Selection history navigation ───────────────────────────────────────

    const canHistoryBack = selectionHistoryIndex > 0;
    const canHistoryForward = selectionHistoryIndex >= 0 &&
    selectionHistoryIndex < selectionHistoryRef.current.length - 1;

    const historyBack = useCallback(() => {
        const hist = selectionHistoryRef.current;
        if (selectionHistoryIndex <= 0) return null;
        const idx = selectionHistoryIndex - 1;
        setSelectionHistoryIndex(idx);
        selectionHistoryIndexRef.current = idx;
        setSelection({ nodeIds: hist[idx].nodeIds, edgeIds: hist[idx].edgeIds });
        return { scrollX: hist[idx].scrollX, scrollY: hist[idx].scrollY };
    }, [selectionHistoryIndex]);

    const historyForward = useCallback(() => {
        const hist = selectionHistoryRef.current;
        if (selectionHistoryIndex >= hist.length - 1) return null;
        const idx = selectionHistoryIndex + 1;
        setSelectionHistoryIndex(idx);
        selectionHistoryIndexRef.current = idx;
        setSelection({ nodeIds: hist[idx].nodeIds, edgeIds: hist[idx].edgeIds });
        return { scrollX: hist[idx].scrollX, scrollY: hist[idx].scrollY };
    }, [selectionHistoryIndex]);

    // ─── Document lifecycle ─────────────────────────────────────────────────

    const setDocument = useCallback((newDoc) => {
        setDoc(newDoc);
        setSelection({ nodeIds: [], edgeIds: [] });
        setDirty(false);
        setSearchOpen(false);
        setSearchQuery('');
        setActiveFilters([]);
        setViewState('editor');
        undoStackRef.current = [];
        redoStackRef.current = [];
        selectionHistoryRef.current = [];
        selectionHistoryIndexRef.current = -1;
        setSelectionHistoryIndex(-1);
        setStackVersion((v) => v + 1);
    }, []);

    // ─── Filter helpers ─────────────────────────────────────────────────────────

    const addFilter = useCallback((clause) => {
        setActiveFilters((prev) => {
            const exists = prev.some(
                (c) => c.field === clause.field && c.op === clause.op &&
                JSON.stringify(c.value) === JSON.stringify(clause.value)
            );
            return exists ? prev : [...prev, clause];
        });
    }, []);

    const removeFilter = useCallback((index) => {
        setActiveFilters((prev) => prev.filter((_, i) => i !== index));
    }, []);

    const clearFilters = useCallback(() => setActiveFilters([]), []);

    const applyPreset = useCallback((clauses) => {
        setActiveFilters(clauses);
    }, []);
    const setView = useCallback((v) => setViewState(v), []);

    // ─── Dispatch ───────────────────────────────────────────────────────────

    const dispatch = useCallback((command) => {
        const currentDoc = docRef.current;
        const inverse = buildInverse(command, currentDoc);
        if (!inverse) return;

        const undoStack = undoStackRef.current;
        const now = Date.now();

        if (shouldCoalesce(undoStack[undoStack.length - 1], command)) {
            const top = undoStack[undoStack.length - 1];
            top.command = command;
            top.timestamp = now;
        } else {
            undoStack.push({ command, inverse, timestamp: now });
            if (undoStack.length > MAX_STACK) undoStack.shift();
        }
        redoStackRef.current = [];

        setDoc((prev) => applyCommand(prev, command));
        setDirty(true);
        setStackVersion((v) => v + 1);
    }, []);

    const undo = useCallback(() => {
        const undoStack = undoStackRef.current;
        if (!undoStack.length) return;
        const entry = undoStack.pop();
        redoStackRef.current.push(entry);
        setDoc((prev) => applyCommand(prev, entry.inverse));
        setDirty(true);
        setStackVersion((v) => v + 1);
    }, []);

    const redo = useCallback(() => {
        const redoStack = redoStackRef.current;
        if (!redoStack.length) return;
        const entry = redoStack.pop();
        undoStackRef.current.push(entry);
        setDoc((prev) => applyCommand(prev, entry.command));
        setDirty(true);
        setStackVersion((v) => v + 1);
    }, []);

    const canUndo = undoStackRef.current.length > 0;
    const canRedo = redoStackRef.current.length > 0;

    const markSaved = useCallback(() => setDirty(false), []);

    const importPartial = useCallback((nodes, edges) => {
        dispatch({ type: 'importPartial', nodes, edges });
    }, [dispatch]);

    // ─── Derived selection ──────────────────────────────────────────────────

    const selectedNodes = useMemo(() =>
    selection.nodeIds
    .map((id) => doc?.nodes?.find((n) => n.id === id))
    .filter(Boolean),
                                  [selection, doc]
    );

    const selectedEdges = useMemo(() =>
    selection.edgeIds
    .map((id) => doc?.edges?.find((e) => e.id === id))
    .filter(Boolean),
                                  [selection, doc]
    );

    // Backward-compat: single selectedNode / selectedEdge (first in selection)
    const selectedNode = selectedNodes.length === 1 ? selectedNodes[0] : null;
    const selectedEdge = selectedEdges.length === 1 ? selectedEdges[0] : null;

    return {
        doc,
        setDocument,
        dispatch,
        undo,
        redo,
        canUndo,
        canRedo,
        selection,
        select,
        toggleSelectNode,
        toggleSelectEdge,
        selectAllVisible,
        clearSelection,
        markSaved,
        selectedNodes,
        selectedEdges,
        selectedNode,
        selectedEdge,
        dirty,
        warnings,
        searchOpen,
        setSearchOpen,
        searchQuery,
        setSearchQuery,
        activeFilters,
        addFilter,
        removeFilter,
        clearFilters,
        applyPreset,
        // Selection history
        canHistoryBack,
        canHistoryForward,
        historyBack,
        historyForward,
        view,
        setView,
        importPartial,
    };
}
