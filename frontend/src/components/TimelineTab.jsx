import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { Undo2, Redo2, Upload } from 'lucide-react';
import { api } from '../api/client.js';
import { useTimelineStore } from '../store/timelineStore.js';
import {
    createNode, createEdge, parseSearchQuery, searchNodes,
    applySearchAndFilters, duplicateNodesAndEdges,
} from '../utils/timelineUtils.js';

import TimelineCanvas from './TimelineCanvas.jsx';
import NodeMinimenu from './NodeMinimenu';
import InspectorPanel from './InspectorPanel.jsx';
import NodePalette from './NodePalette.jsx';
import EdgeCreateDialog from './EdgeCreateDialog';
import TrackManager from './TrackManager';
import TimelineSearchBar from './TimelineSearchBar.jsx';
import FilterChips from './FilterChips.jsx';
import FilterPresets from './FilterPresets.jsx';
import DeleteConfirmDialog from './DeleteConfirmDialog.jsx';
// Phase 11
import SpreadsheetView from './SpreadsheetView.jsx';
import GraphView from './GraphView';
import ExportMenu from './ExportMenu.jsx';
// Phase 13
import EventCardPopup from './EventCardPopup.jsx';
import ImportDialog from './ImportDialog.jsx';
import SynchronismTable from './SynchronismTable.jsx';
import NarrativeView from './NarrativeView.jsx';
import ProphecyChainView from './ProphecyChainView.jsx';
import CovenantMapView from './CovenantMapView.jsx';
import AnalysisView from './AnalysisView.jsx';
import TimelineSwitcher from './TimelineSwitcher.jsx';
import NewTimelineDialog from './NewTimelineDialog.jsx';
import DeleteTimelineDialog from './DeleteTimelineDialog.jsx';
import SaveBeforeSwitchingDialog from './SaveBeforeSwitchingDialog.jsx';

// Phase 11: View definitions
const VIEWS = [
    { key: 'editor', label: 'Editor', num: 1 },
{ key: 'timeline', label: 'Timeline', num: 2 },
{ key: 'spreadsheet', label: 'Spreadsheet', num: 3 },
{ key: 'graph', label: 'Graph', num: 4 },
{ key: 'synchronism', label: 'Sync', num: 5 },
{ key: 'narrative', label: 'Narrative', num: 6 },
{ key: 'prophecy', label: 'Prophecy', num: 7 },
{ key: 'covenant', label: 'Covenant', num: 8 },
{ key: 'analysis', label: 'Analysis', num: 9 },
];

export default function TimelineTab({ isLoggedIn }) {
    const [timelines, setTimelines] = useState([]);
    const [activeId, setActiveId] = useState(null);
    const [loadedDocs, setLoadedDocs] = useState(new Map()); // id → normalized doc (max 5)
    const [switching, setSwitching] = useState(false);
    const [pendingSwitch, setPendingSwitch] = useState(null); // targetId when dirty
    const [newOpen, setNewOpen] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState(null);
    const [recentIds, setRecentIds] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [minimenu, setMinimenu] = useState(null);
    const [doc, setDoc] = useState(null);
    const [pendingEdge, setPendingEdge] = useState(null);
    const [pendingDelete, setPendingDelete] = useState(null);
    const [hoverNode, setHoverNode] = useState(null); // { node, position: {x, y} }
    const [importOpen, setImportOpen] = useState(false);
    const [dragOver, setDragOver] = useState(false);
    const pendingFileRef = useRef(null);


    const store = useTimelineStore(null);

    // ─── Hover (timeline view) ─────────────────────────────────────────────────}
    const hoverEnterTimer = useRef(null);
    const hoverLeaveTimer = useRef(null);
    const HOVER_ENTER_DELAY = 150;
    const HOVER_LEAVE_DELAY = 250;

    const handleHoverNode = useCallback((node, screenX, screenY) => {
        // Cancel any pending leave (cursor moved back onto a node)
        if (hoverLeaveTimer.current) {
            clearTimeout(hoverLeaveTimer.current);
            hoverLeaveTimer.current = null;
        }
        // Cancel any pending enter (cursor jumped to a different node)
        if (hoverEnterTimer.current) {
            clearTimeout(hoverEnterTimer.current);
        }
        // Debounce: only show card if cursor stays on this node for 150ms
        hoverEnterTimer.current = setTimeout(() => {
            setHoverNode({ node, position: { x: screenX, y: screenY } });
            hoverEnterTimer.current = null;
        }, HOVER_ENTER_DELAY);
    }, []);

    const handleHoverLeave = useCallback(() => {
        // Cancel any pending enter
        if (hoverEnterTimer.current) {
            clearTimeout(hoverEnterTimer.current);
            hoverEnterTimer.current = null;
        }
        // Start leave grace period
        hoverLeaveTimer.current = setTimeout(() => {
            setHoverNode(null);
            hoverLeaveTimer.current = null;
        }, HOVER_LEAVE_DELAY);
    }, []);

    const handleCardEnter = useCallback(() => {
        if (hoverLeaveTimer.current) {
            clearTimeout(hoverLeaveTimer.current);
            hoverLeaveTimer.current = null;
        }
    }, []);

    const handleCardLeave = useCallback(() => {
        hoverLeaveTimer.current = setTimeout(() => {
            setHoverNode(null);
            hoverLeaveTimer.current = null;
        }, HOVER_LEAVE_DELAY);
    }, []);

    // Clean up on unmount
    useEffect(() => () => {
        if (hoverEnterTimer.current) clearTimeout(hoverEnterTimer.current);
        if (hoverLeaveTimer.current) clearTimeout(hoverLeaveTimer.current);
    }, []);

    // ─── Search / Filter derived state ─────────────────────────────────────
    const parsedSearch = useMemo(() => {
        if (!store.searchOpen || !store.searchQuery) return null;
        return parseSearchQuery(store.searchQuery);
    }, [store.searchOpen, store.searchQuery]);

    const matchCount = useMemo(() => {
        if (!parsedSearch || !store.doc) return null;
        return searchNodes(store.doc.nodes, parsedSearch).size;
    }, [parsedSearch, store.doc]);

    const dimmedIds = useMemo(() => {
        if (!store.doc) return new Set();
        return applySearchAndFilters(store.doc, parsedSearch, store.activeFilters);
    }, [store.doc, parsedSearch, store.activeFilters]);

    // ─── Graph view: dimmed edges (dim if either endpoint is dimmed) ───────
    const dimmedEdgeIds = useMemo(() => {
        if (!store.doc) return new Set();
        const set = new Set();
        for (const e of store.doc.edges) {
            if (dimmedIds.has(e.from) || dimmedIds.has(e.to)) set.add(e.id);
        }
        return set;
    }, [store.doc, dimmedIds]);

    const { warningNodeIds, warningEdgeIds } = useMemo(() => {
        const nodeIds = new Set();
        const edgeIds = new Set();
        for (const w of store.warnings) {
            if (w.nodeId) nodeIds.add(w.nodeId);
            if (w.edgeId) edgeIds.add(w.edgeId);
        }
        return { warningNodeIds: nodeIds, warningEdgeIds: edgeIds };
    }, [store.warnings]);

    // ─── Locked node IDs (for canvas glyph) ────────────────────────────────
    const lockedNodeIds = useMemo(() => {
        if (!store.doc) return new Set();
        return new Set(store.doc.nodes.filter((n) => n.locked).map((n) => n.id));
    }, [store.doc]);

    // ─── Selection derived ─────────────────────────────────────────────────
    const hasSelection = store.selection.nodeIds.length > 0 || store.selection.edgeIds.length > 0;
    const isBatchMode = store.selection.nodeIds.length > 1 ||
    (store.selection.nodeIds.length > 0 && store.selection.edgeIds.length > 0);

    // ─── Handlers ──────────────────────────────────────────────────────────

    const handleClusterTap = useCallback(({ x, y, nodes }) => {
        setMinimenu({ x, y, nodes });
    }, []);

    const closeMinimenu = useCallback(() => setMinimenu(null), []);

    const handleSelect = useCallback((node) => {
        store.select([node.id], []);
        setMinimenu(null);
    }, [store]);

    const handleSelectNode = useCallback((id) => {
        store.select([id], []);
    }, [store]);

    const handleSelectEdge = useCallback((id) => {
        store.select([], [id]);
    }, [store]);

    const handleToggleSelectNode = useCallback((id) => {
        store.toggleSelectNode(id);
    }, [store]);

    const handleToggleSelectEdge = useCallback((id) => {
        store.toggleSelectEdge(id);
    }, [store]);

    const handleSelectAllVisible = useCallback(() => {
        if (!store.doc) return;
        const ids = store.doc.nodes.map((n) => n.id);
        store.selectAllVisible(ids);
    }, [store]);

    const handleMarqueeSelect = useCallback((ids) => {
        store.select(ids, []);
    }, [store]);

    const handleCreateNode = useCallback((kind, year) => {
        if (!store.doc) return;
        const nodes = store.doc.nodes;
        const centerYear = year ?? Math.round(
            (store.doc.meta.yearRange[0] + store.doc.meta.yearRange[1]) / 2
        );
        const node = createNode(kind, centerYear, nodes);
        store.dispatch({ type: 'node.create', node });
        store.select([node.id], []);
    }, [store]);

    const handleCreateEdge = useCallback((fromId, toId) => {
        setPendingEdge({ fromId, toId });
    }, []);

    const confirmCreateEdge = useCallback((extras) => {
        if (!pendingEdge) return;
        const edge = createEdge(
            pendingEdge.fromId,
            pendingEdge.toId,
            extras.kind,
            extras.confidence,
            store.doc.edges,
            extras
        );
        store.dispatch({ type: 'edge.create', edge });
        store.select([], [edge.id]);
        setPendingEdge(null);
    }, [pendingEdge, store]);

    // ─── Delete logic ──────────────────────────────────────────────────────

    const triggerDelete = useCallback(() => {
        const { nodeIds, edgeIds } = store.selection;
        if (!nodeIds.length && !edgeIds.length) return;
        if (!store.doc) return;

        const lockedNodes = store.doc.nodes.filter((n) => nodeIds.includes(n.id) && n.locked);
        const lockedEdges = store.doc.edges.filter((e) => edgeIds.includes(e.id) && e.locked);
        if (lockedNodes.length || lockedEdges.length) {
            console.warn(`Cannot delete: ${lockedNodes.length + lockedEdges.length} locked item(s). Unlock first.`);
            return;
        }

        const nodeItems = store.doc.nodes
        .filter((n) => nodeIds.includes(n.id))
        .map((n) => ({ id: n.id, label: n.label, kind: n.kind, type: 'node' }));

        const edgeItems = store.doc.edges
        .filter((e) => edgeIds.includes(e.id))
        .map((e) => ({
            id: e.id,
            label: `${e.from} → ${e.to}`,
            kind: e.kind,
            type: 'edge',
        }));

        const cascadingEdges = store.doc.edges
        .filter((e) => nodeIds.includes(e.from) || nodeIds.includes(e.to))
        .filter((e) => !edgeIds.includes(e.id))
        .map((e) => ({
            id: e.id,
            from: e.from,
            to: e.to,
            kind: e.kind,
            fromLabel: store.doc.nodes.find((n) => n.id === e.from)?.label || e.from,
                     toLabel: store.doc.nodes.find((n) => n.id === e.to)?.label || e.to,
        }));

        setPendingDelete({ nodeIds, edgeIds, items: [...nodeItems, ...edgeItems], cascadingEdges });
    }, [store]);

    const confirmDelete = useCallback(() => {
        if (!pendingDelete) return;
        store.dispatch({
            type: 'batch.remove',
            nodeIds: pendingDelete.nodeIds,
            edgeIds: pendingDelete.edgeIds,
        });
        store.clearSelection();
        setPendingDelete(null);
    }, [pendingDelete, store]);

    // ─── Duplicate logic ───────────────────────────────────────────────────

    const triggerDuplicate = useCallback(() => {
        const { nodeIds, edgeIds } = store.selection;
        if (!nodeIds.length && !edgeIds.length) return;
        if (!store.doc) return;
        const { newNodes, newEdges } = duplicateNodesAndEdges(nodeIds, edgeIds, store.doc);
        if (!newNodes.length && !newEdges.length) return;
        store.dispatch({ type: 'batch.duplicate', newNodes, newEdges });
    }, [store]);

    // ─── Lock toggle ───────────────────────────────────────────────────────

    const triggerToggleLock = useCallback((locked) => {
        const { nodeIds, edgeIds } = store.selection;
        if (!nodeIds.length && !edgeIds.length) return;
        const targetLocked = locked !== undefined ? locked : undefined;
        store.dispatch({ type: 'batch.toggleLock', nodeIds, edgeIds, locked: targetLocked ?? !allCurrentlyLocked() });

        function allCurrentlyLocked() {
            const selNodes = store.doc.nodes.filter((n) => nodeIds.includes(n.id));
            const selEdges = store.doc.edges.filter((e) => edgeIds.includes(e.id));
            const all = [...selNodes, ...selEdges];
            return all.length > 0 && all.every((item) => item.locked);
        }
    }, [store]);

    // ─── Sync store when doc loads ─────────────────────────────────────────
    const prevDocRef = useRef(null);

    useEffect(() => {
        if (doc && doc !== prevDocRef.current) {
            prevDocRef.current = doc;
            const normalized = {
                ...doc,
                nodes: doc.nodes || [],
                edges: doc.edges || [],
                display: doc.display || { tracks: [] },
            };
            store.setDocument(normalized);
        }
    }, [doc]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        if (!isLoggedIn) return;
        setLoading(true);
        api.listTimelines()
        .then(setTimelines)
        .catch((e) => setError(e))
        .finally(() => setLoading(false));
    }, [isLoggedIn]);

    useEffect(() => {
        if (!isLoggedIn) return;
        api.getTimelinePrefs().then((prefs) => {
            if (Array.isArray(prefs.recentTimelines)) setRecentIds(prefs.recentTimelines);
        }).catch(() => {});
    }, [isLoggedIn]);

    useEffect(() => {
        if (!timelines.length) { setDoc(null); return; }
        const id = activeId || timelines[0].id;
        setLoading(true);
        api.getTimeline(id)
        .then((data) => {
            const normalized = {
                ...data,
                nodes: data.nodes || [],
                edges: data.edges || [],
                display: data.display || { tracks: [] },
                meta: { ...data.meta, yearRange: data.meta?.yearRange || [-5000, 100] },
            };
            setDoc(normalized);
            setLoadedDocs((prev) => {
                const next = new Map(prev);
                next.set(id, normalized);
                // LRU eviction: if > 5, remove oldest (first key in Map insertion order)
                if (next.size > 5) {
                    const firstKey = next.keys().next().value;
                    next.delete(firstKey);
                }
                return next;
            });
        })
        .catch((e) => setError(e))
        .finally(() => setLoading(false));
    }, [activeId, timelines]);

    // ─── Keyboard shortcuts ────────────────────────────────────────────────

    const storeRef = useRef(store);
    storeRef.current = store;

    const triggerDeleteRef = useRef(triggerDelete);
    triggerDeleteRef.current = triggerDelete;
    const triggerDuplicateRef = useRef(triggerDuplicate);
    triggerDuplicateRef.current = triggerDuplicate;
    const triggerToggleLockRef = useRef(triggerToggleLock);
    triggerToggleLockRef.current = triggerToggleLock;
    const handleSelectAllVisibleRef = useRef(handleSelectAllVisible);
    handleSelectAllVisibleRef.current = handleSelectAllVisible;
    const searchOpenRef = useRef(store.searchOpen);
    searchOpenRef.current = store.searchOpen;

    useEffect(() => {
        const handler = (e) => {
            const mod = e.metaKey || e.ctrlKey;
            const s = storeRef.current;

            // ── Undo / Redo ──
            if (mod && e.key === 'z' && !e.shiftKey) {
                e.preventDefault();
                s.undo();
                return;
            }
            if ((mod && e.key === 'z' && e.shiftKey) || (mod && e.key === 'y')) {
                e.preventDefault();
                s.redo();
                return;
            }

            // ── Ctrl+F: Search ──
            if (mod && e.key === 'f') {
                e.preventDefault();
                if (!searchOpenRef.current) {
                    requestAnimationFrame(() => {
                        document.querySelector('[data-testid="search-input"]')?.focus();
                    });
                } else {
                    document.querySelector('[data-testid="search-input"]')?.focus();
                }
                return;
            }

            // ── Ctrl+A: Select all ──
            if (mod && e.key === 'a') {
                e.preventDefault();
                handleSelectAllVisibleRef.current();
                return;
            }

            // ── Ctrl+D: Duplicate ──
            if (mod && e.key === 'd') {
                e.preventDefault();
                triggerDuplicateRef.current();
                return;
            }

            // ── Ctrl+L: Lock/Unlock ──
            if (mod && e.key === 'l') {
                e.preventDefault();
                triggerToggleLockRef.current();
                return;
            }

            // ── Number keys 1-7 for view switch ──
            if (!mod && !e.altKey && !e.shiftKey) {
                const tag = document.activeElement?.tagName;
                if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
                const viewNum = parseInt(e.key, 10);
                if (viewNum >= 1 && viewNum <= 9) {
                    const viewDef = VIEWS.find((v) => v.num === viewNum);
                    if (viewDef) {
                        e.preventDefault();
                        s.setView(viewDef.key);
                        return;
                    }
                }
            }

            // ── Delete / Backspace ──
            if (e.key === 'Delete' || e.key === 'Backspace') {
                const { nodeIds, edgeIds } = s.selection;
                if (!nodeIds.length && !edgeIds.length) return;
                const tag = document.activeElement?.tagName;
                if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
                e.preventDefault();
                triggerDeleteRef.current();
                return;
            }

            // ── Esc: Clear selection / close search ──
            if (e.key === 'Escape') {
                if (searchOpenRef.current) {
                    s.setSearchOpen(false);
                } else if (s.selection.nodeIds.length || s.selection.edgeIds.length) {
                    s.clearSelection();
                }
                return;
            }

            // ── Alt+Left / Alt+Right: Selection history ──
            if (e.altKey && e.key === 'ArrowLeft') {
                e.preventDefault();
                const result = s.historyBack();
                if (result) { }
                return;
            }
            if (e.altKey && e.key === 'ArrowRight') {
                e.preventDefault();
                const result = s.historyForward();
                if (result) { }
                return;
            }
        };
        document.addEventListener('keydown', handler);
        return () => document.removeEventListener('keydown', handler);
    }, []);

    const doSwitch = useCallback(async (targetId) => {
        setSwitching(true);
        try {
            let docToUse;
            const cached = loadedDocs.get(targetId);
            if (cached) {
                docToUse = cached;
            } else {
                const data = await api.getTimeline(targetId);
                docToUse = {
                    ...data,
                    nodes: data.nodes || [],
                    edges: data.edges || [],
                    display: data.display || { tracks: [] },
                    meta: { ...data.meta, yearRange: data.meta?.yearRange || [-5000, 100] },
                };
                setLoadedDocs((prev) => {
                    const next = new Map(prev);
                    next.set(targetId, docToUse);
                    if (next.size > 5) {
                        const firstKey = next.keys().next().value;
                        next.delete(firstKey);
                    }
                    return next;
                });
            }
            setDoc(docToUse);
            setActiveId(targetId);

            // Update recent
            setRecentIds((prev) => {
                const updated = [targetId, ...prev.filter((id) => id !== targetId)].slice(0, 10);
                api.setTimelinePref('recentTimelines', updated).catch(() => {});
                return updated;
            });
        } catch (e) {
            setError(e);
        } finally {
            setSwitching(false);
        }
    }, [loadedDocs]);

    const handleSwitch = useCallback((targetId) => {
        if (switching) return;
        if (targetId === activeId) return;
        if (store.dirty) {
            setPendingSwitch(targetId);
        } else {
            doSwitch(targetId);
        }
    }, [activeId, store.dirty, doSwitch]);

    const handleSaveAndSwitch = useCallback(async () => {
        const id = activeId;
        if (!id || !store.doc) { setPendingSwitch(null); return; }
        try {
            await api.saveTimeline(id, store.doc);
            store.markSaved();
        } catch (err) {
            console.warn('Save failed:', err.message);
        }
        const target = pendingSwitch;
        setPendingSwitch(null);
        if (target) doSwitch(target);
    }, [activeId, store.doc, store.markSaved, pendingSwitch, doSwitch]);

        const handleDiscardAndSwitch = useCallback(() => {
            const target = pendingSwitch;
            setPendingSwitch(null);
            if (target) doSwitch(target);
        }, [pendingSwitch, doSwitch]);

            const handleCreateTimeline = useCallback(async ({ title, yearRange, defaultChronology }) => {
                try {
                    const { id } = await api.createTimeline({ title, yearRange, defaultChronology });
                    setNewOpen(false);
                    // Refresh list
                    const updated = await api.listTimelines();
                    setTimelines(updated);
                    // Switch to it (empty doc)
                    const emptyDoc = {
                        meta: { title, author: null, schemaVersion: 1, version: 1, defaultChronology, yearRange },
                        nodes: [],
                        edges: [],
                        display: { tracks: [] },
                    };
                    setDoc(emptyDoc);
                    setActiveId(id);
                    setLoadedDocs((prev) => {
                        const next = new Map(prev);
                        next.set(id, emptyDoc);
                        if (next.size > 5) {
                            const firstKey = next.keys().next().value;
                            next.delete(firstKey);
                        }
                        return next;
                    });
                    setRecentIds((prev) => {
                        const updated = [id, ...prev.filter((x) => x !== id)].slice(0, 10);
                        api.setTimelinePref('recentTimelines', updated).catch(() => {});
                        return updated;
                    });
                } catch (e) {
                    setError(e);
                }
            }, []);

            const handleDeleteTimeline = useCallback(async (id) => {
                try {
                    await api.deleteTimeline(id);
                    setDeleteTarget(null);
                    setLoadedDocs((prev) => {
                        const next = new Map(prev);
                        next.delete(id);
                        return next;
                    });
                    const updated = await api.listTimelines();
                    setTimelines(updated);
                    if (id === activeId) {
                        if (updated.length > 0) {
                            doSwitch(updated[0].id);
                        } else {
                            setDoc(null);
                            setActiveId(null);
                        }
                    }
                } catch (e) {
                    setError(e);
                }
            }, [activeId, doSwitch]);

            // Compute referencing timelines (Phase 16: scan loaded docs only)
            const referencingTimelines = useMemo(() => {
                if (!deleteTarget) return [];
                const refs = [];
                for (const [id, d] of loadedDocs) {
                    if (id === deleteTarget.id) continue;
                    const hasRef = (d.nodes || []).some((n) => n.ref && n.ref.startsWith(`${deleteTarget.id}:`));
                    if (hasRef) {
                        const t = timelines.find((x) => x.id === id);
                        refs.push({ id, title: t?.title || id });
                    }
                }
                return refs;
            }, [deleteTarget, loadedDocs, timelines]);



    // ─── Autosave ──────────────────────────────────────────────────────────

    const savingRef = useRef(false);
    const debounceRef = useRef(null);
    const timelineIdRef = useRef(null);

    timelineIdRef.current = activeId || (timelines.length ? timelines[0].id : null);

    const doAutosave = useCallback(async () => {
        const id = timelineIdRef.current;
        if (!id || !store.doc || savingRef.current) return;
        savingRef.current = true;
        try {
            await api.autosaveTimeline(id, store.doc);
            store.markSaved();
        } catch (err) {
            console.warn('Autosave failed:', err.message);
        } finally {
            savingRef.current = false;
        }
    }, [store.doc, store.markSaved]);

    useEffect(() => {
        if (!store.dirty) return;
        debounceRef.current = setTimeout(doAutosave, 2000);
        return () => clearTimeout(debounceRef.current);
    }, [store.dirty, doAutosave]);

    useEffect(() => {
        const onVisibility = () => {
            if (document.hidden && store.dirty) doAutosave();
        };
            const onBlur = () => {
                if (store.dirty) doAutosave();
            };
                const onBeforeUnload = () => {
                    if (store.dirty) {
                        const id = timelineIdRef.current;
                        if (id && store.doc) {
                            const xhr = new XMLHttpRequest();
                            xhr.open('PUT', `/api/timelines/${id}/autosave`, false);
                            xhr.setRequestHeader('Content-Type', 'application/json');
                            xhr.send(JSON.stringify(store.doc));
                        }
                    }
                };
                document.addEventListener('visibilitychange', onVisibility);
                window.addEventListener('blur', onBlur);
                window.addEventListener('beforeunload', onBeforeUnload);
                return () => {
                    document.removeEventListener('visibilitychange', onVisibility);
                    window.removeEventListener('blur', onBlur);
                    window.removeEventListener('beforeunload', onBeforeUnload);
                };
    }, [store.dirty, store.doc, doAutosave]);

    // ─── Guards ────────────────────────────────────────────────────────────

    if (!isLoggedIn) {
        return (
            <div className="flex h-full items-center justify-center">
            <p className="text-sm text-gray-400">Sign in to view timelines.</p>
            </div>
        );
    }

    if (loading) {
        return (
            <div className="flex h-full items-center justify-center">
            <p className="text-sm text-gray-500 animate-pulse">Loading timeline…</p>
            </div>
        );
    }

    if (error) {
        return (
            <div className="flex h-full flex-col items-center justify-center gap-2">
            <p className="text-sm text-red-500">{error.message}</p>
            <button
            className="text-xs text-blue-500 hover:underline"
            onClick={() => { setError(null); setActiveId(null); }}
            >
            Retry
            </button>
            </div>
        );
    }

    if (!doc) {
        return (
            <div className="flex h-full flex-col items-center justify-center gap-4">
            <p className="text-sm text-muted">No timeline open.</p>
            <div className="flex gap-2">
            <button
            onClick={() => setNewOpen(true)}
            className="text-xs px-3 py-1.5 rounded bg-brass/20 text-brass hover:bg-brass/30"
            >
            + New timeline
            </button>
            <button
            onClick={() => setImportOpen(true)}
            className="text-xs px-3 py-1.5 rounded border border-rule text-muted hover:text-parchment"
            >
            Import .timeline.json
            </button>
            </div>
            {recentIds.length > 0 && (
                <div className="flex flex-col gap-1 mt-2">
                <span className="text-micro text-muted uppercase tracking-wide">Recent</span>
                {recentIds.slice(0, 5).map((id) => {
                    const t = timelines.find((x) => x.id === id);
                    if (!t) return null;
                    return (
                        <button
                        key={id}
                        onClick={() => doSwitch(id)}
                        className="text-xs text-muted hover:text-parchment text-left"
                        >
                        • {t.title}
                        </button>
                    );
                })}
                </div>
            )}
            {newOpen && (
                <NewTimelineDialog onCreate={handleCreateTimeline} onCancel={() => setNewOpen(false)} />
            )}
            {importOpen && (
                <ImportDialog
                currentDoc={null}
                onImport={(incomingDoc, mode) => {
                    setImportOpen(false);
                    if (mode === 'new' || mode === 'partial') {
                        api.importTimeline(incomingDoc).then(({ id }) => {
                            api.listTimelines().then(setTimelines);
                            doSwitch(id);
                        });
                    }
                }}
                onCancel={() => setImportOpen(false)}
                />
            )}
            </div>
        );
    }


    return (
        <div className="flex flex-col h-full">
        <div
        className="flex flex-col h-full"
        onDragOver={(e) => {
            if (e.dataTransfer.types.includes('Files')) {
                e.preventDefault();
                setDragOver(true);
            }
        }}
        onDragLeave={(e) => {
            if (e.currentTarget === e.target) setDragOver(false);
        }}
        onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            const file = e.dataTransfer.files?.[0];
            if (file && file.name.endsWith('.json')) {
                setImportOpen(true);
                // Pass the file to ImportDialog via a ref or state
                pendingFileRef.current = file;
            }
        }}
        >
        {dragOver && (
            <div className="absolute inset-0 z-40 bg-ink/40 border-2 border-dashed border-brass flex items-center justify-center pointer-events-none">
            <span className="text-parchment font-display text-lg">Drop .json to import</span>
            </div>
        )}
        {/* ─── Top bar ─────────────────────────────────────────────────── */}
        <div className="flex items-center gap-1.5 px-3 py-1.5 border-b border-rule shrink-0 relative z-10">
        <button
        onClick={store.undo}
        disabled={!store.canUndo}
        className={`p-1 rounded transition-colors ${
            store.canUndo
            ? 'text-parchment hover:bg-ink/30'
            : 'text-muted/40 cursor-default'
        }`}
        title="Undo (Ctrl+Z)"
        >
        <Undo2 size={14} />
        </button>
        <button
        onClick={store.redo}
        disabled={!store.canRedo}
        className={`p-1 rounded transition-colors ${
            store.canRedo
            ? 'text-parchment hover:bg-ink/30'
            : 'text-muted/40 cursor-default'
        }`}
        title="Redo (Ctrl+Shift+Z)"
        >
        <Redo2 size={14} />
        </button>
        {store.dirty && (
            <span className="w-1.5 h-1.5 rounded-full bg-brass ml-1" title="Unsaved changes" />
        )}
        {store.dirty && (
            <button
            onClick={async () => {
                const id = timelineIdRef.current;
                if (!id || !store.doc || savingRef.current) return;
                savingRef.current = true;
                try {
                    await api.saveTimeline(id, store.doc);
                    store.markSaved();
                } catch (err) {
                    console.warn('Save failed:', err.message);
                } finally {
                    savingRef.current = false;
                }
            }}
            className="text-xs text-muted hover:text-parchment transition-colors ml-1"
            >
            Save
            </button>

        )}
        <ExportMenu
        doc={store.doc}
        view={store.view}
        selectedNodeIds={store.selection.nodeIds}
        />
        <button
        onClick={() => setImportOpen(true)}
        className="flex items-center gap-1.5 text-muted hover:text-parchment text-sm px-2 py-1.5"
        title="Import timeline"
        >
        <Upload size={16} />
        </button>

        {/* Search bar */}
        <div className="ml-2 flex-1 max-w-xs">
        <TimelineSearchBar
        searchOpen={store.searchOpen}
        searchQuery={store.searchQuery}
        setSearchOpen={store.setSearchOpen}
        setSearchQuery={store.setSearchQuery}
        matchCount={matchCount}
        />
        </div>
        <TimelineSwitcher
        timelines={timelines}
        activeId={activeId}
        onSwitch={handleSwitch}
        onNew={() => setNewOpen(true)}
        onImport={() => setImportOpen(true)}
        onDelete={(id) => setDeleteTarget(timelines.find((t) => t.id === id))}
        recentIds={recentIds}
        disabled={switching}
        />

        <div className="flex-1" />

        {/* View switcher */}
        <div className="flex rounded overflow-hidden border border-rule mr-2">
        {VIEWS.map((v) => (
            <button
            key={v.key}
            onClick={() => store.setView(v.key)}
            className={`px-2 py-0.5 text-xs transition-colors ${
                store.view === v.key
                ? 'bg-brass/10 text-brass'
                : 'text-muted hover:text-parchment'
            }`}
            title={`${v.label} (${v.num})`}
            >
            {v.label}
            </button>
        ))}
        </div>


        </div>

        {/* ─── Below: left panel + right side ──────────────────────────── */}
        <div className="flex flex-1 min-h-0">
        {/* Left panel — shown only in editor view */}
        {store.view === 'editor' && (
            <div className="w-56 border-r border-rule flex flex-col shrink-0 overflow-y-auto">

            <FilterChips
            activeFilters={store.activeFilters}
            removeFilter={store.removeFilter}
            clearFilters={store.clearFilters}
            />

            <FilterPresets
            applyPreset={store.applyPreset}
            activeFilters={store.activeFilters}
            />

            <div className="border-b border-rule px-3 py-2">
            <NodePalette onCreate={handleCreateNode} vertical />
            </div>

            <div className="px-3 py-2">
            <TrackManager
            tracks={store.doc?.display?.tracks || []}
            dispatch={store.dispatch}
            />
            </div>
            </div>
        )}

        {/* Right side */}
        <div className="flex-1 flex flex-col min-w-0">
        {store.view === 'spreadsheet' ? (
            <SpreadsheetView
            doc={store.doc}
            dispatch={store.dispatch}
            selection={store.selection}
            select={store.select}
            toggleSelectNode={store.toggleSelectNode}
            toggleSelectEdge={store.toggleSelectEdge}
            dimmedIds={dimmedIds}
            searchOpen={store.searchOpen}
            />
        ) : store.view === 'graph' ? (
            <div className="flex flex-1 min-h-0">
            <div className="flex-1 min-h-0">
            <GraphView
            nodes={store.doc.nodes}
            edges={store.doc.edges}
            selectedNodeIds={store.selection.nodeIds}
            selectedEdgeIds={store.selection.edgeIds}
            dimmedNodeIds={dimmedIds}
            dimmedEdgeIds={dimmedEdgeIds}
            lockedNodeIds={lockedNodeIds}
            onSelectNode={(id) => {
                if (id) store.select([id], [])
                    else store.clearSelection()
            }}
            onSelectEdge={(id) => {
                if (id) store.select([], [id])
                    else store.clearSelection()
            }}
            onToggleSelectNode={(id) => store.toggleSelectNode(id)}
            onToggleSelectEdge={(id) => store.toggleSelectEdge(id)}
            />
            </div>
            <InspectorPanel
            node={store.selectedNode}
            edge={store.selectedEdge}
            nodes={store.selectedNodes}
            edges={store.selectedEdges}
            warnings={store.warnings}
            onDispatch={store.dispatch}
            onToggleLock={triggerToggleLock}
            onDelete={triggerDelete}
            />
            </div>
        ) : store.view === 'synchronism' ? (
            <div className="flex flex-col flex-1 min-h-0">
            <div className="flex-1 min-h-0">
            <SynchronismTable
            doc={store.doc}
            dimmedIds={dimmedIds}
            searchOpen={store.searchOpen}
            onSelectEdge={(id) => store.select([], [id])}
            />
            </div>
            <div
            className="border-t border-rule transition-all duration-200 overflow-hidden shrink-0"
            style={{ height: hasSelection ? 200 : 32 }}
            >
            {hasSelection ? (
                <InspectorPanel
                nodes={store.selectedNodes}
                edges={store.selectedEdges}
                doc={store.doc}
                dispatch={store.dispatch}
                onClose={store.clearSelection}
                warnings={store.warnings}
                onToggleLock={triggerToggleLock}
                onDelete={triggerDelete}
                />
            ) : (
                <div className="flex h-full items-center justify-center">
                <span className="text-xs text-muted">Click a row to inspect</span>
                </div>
            )}
            </div>
            </div>
        ) : store.view === 'narrative' ? (
            <div className="flex flex-col flex-1 min-h-0">
            <div className="flex-1 min-h-0">
            <NarrativeView
            doc={store.doc}
            dispatch={store.dispatch}
            selection={store.selection}
            select={store.select}
            dimmedIds={dimmedIds}
            searchOpen={store.searchOpen}
            />
            </div>
            <div
            className="border-t border-rule transition-all duration-200 overflow-hidden shrink-0"
            style={{ height: hasSelection ? 200 : 32 }}
            >
            {hasSelection ? (
                <InspectorPanel
                nodes={store.selectedNodes}
                edges={store.selectedEdges}
                doc={store.doc}
                dispatch={store.dispatch}
                onClose={store.clearSelection}
                warnings={store.warnings}
                onToggleLock={triggerToggleLock}
                onDelete={triggerDelete}
                />
            ) : (
                <div className="flex h-full items-center justify-center">
                <span className="text-xs text-muted">Click a card to inspect</span>
                </div>
            )}
            </div>
            </div>
        ) : store.view === 'prophecy' ? (
            <div className="flex flex-col flex-1 min-h-0">
            <div className="flex-1 min-h-0">
            <ProphecyChainView
            doc={store.doc}
            selectedNodeIds={new Set(store.selection.nodeIds)}
            selectedEdgeIds={new Set(store.selection.edgeIds)}
            dimmedNodeIds={dimmedIds}
            dimmedEdgeIds={dimmedEdgeIds}
            onSelectNode={(id) => { if (id) store.select([id], []); else store.clearSelection(); }}
            onSelectEdge={(id) => { if (id) store.select([], [id]); else store.clearSelection(); }}
            />
            </div>
            <div
            className="border-t border-rule transition-all duration-200 overflow-hidden shrink-0"
            style={{ height: hasSelection ? 200 : 32 }}
            >
            {hasSelection ? (
                <InspectorPanel
                nodes={store.selectedNodes}
                edges={store.selectedEdges}
                doc={store.doc}
                dispatch={store.dispatch}
                onClose={store.clearSelection}
                warnings={store.warnings}
                onToggleLock={triggerToggleLock}
                onDelete={triggerDelete}
                />
            ) : (
                <div className="flex h-full items-center justify-center">
                <span className="text-xs text-muted">Click a node or edge to inspect</span>
                </div>
            )}
            </div>
            </div>
        ) : store.view === 'covenant' ? (
            <div className="flex flex-col flex-1 min-h-0">
            <div className="flex-1 min-h-0">
            <CovenantMapView
            doc={store.doc}
            selectedNodeIds={new Set(store.selection.nodeIds)}
            selectedEdgeIds={new Set(store.selection.edgeIds)}
            dimmedNodeIds={dimmedIds}
            onSelectNode={(id) => { if (id) store.select([id], []); else store.clearSelection(); }}
            onSelectEdge={(id) => { if (id) store.select([], [id]); else store.clearSelection(); }}
            />
            </div>
            <div
            className="border-t border-rule transition-all duration-200 overflow-hidden shrink-0"
            style={{ height: hasSelection ? 200 : 32 }}
            >
            {hasSelection ? (
                <InspectorPanel
                nodes={store.selectedNodes}
                edges={store.selectedEdges}
                doc={store.doc}
                dispatch={store.dispatch}
                onClose={store.clearSelection}
                warnings={store.warnings}
                onToggleLock={triggerToggleLock}
                onDelete={triggerDelete}
                />
            ) : (
                <div className="flex h-full items-center justify-center">
                <span className="text-xs text-muted">Click a covenant to inspect</span>
                </div>
            )}
            </div>
            </div>
        ) : store.view === 'analysis' ? (
            <div className="flex flex-col flex-1 min-h-0">
            <div className="flex-1 min-h-0">
            <AnalysisView
            doc={store.doc}
            selectedNodeIds={new Set(store.selection.nodeIds)}
            onSelectNode={(id) => { if (id) store.select([id], []); else store.clearSelection(); }}
            />
            </div>
            <div
            className="border-t border-rule transition-all duration-200 overflow-hidden shrink-0"
            style={{ height: hasSelection ? 200 : 32 }}
            >
            {hasSelection ? (
                <InspectorPanel
                nodes={store.selectedNodes}
                edges={store.selectedEdges}
                doc={store.doc}
                dispatch={store.dispatch}
                onClose={store.clearSelection}
                warnings={store.warnings}
                onToggleLock={triggerToggleLock}
                onDelete={triggerDelete}
                />
            ) : (
                <div className="flex h-full items-center justify-center">
                <span className="text-xs text-muted">Click a node to inspect</span>
                </div>
            )}
            </div>
            </div>
        ) : store.view === 'timeline' ? (
            /* Phase 13: Timeline (card) view — read-only canvas + card popup */
            <div className="flex-1 overflow-hidden relative">
            <TimelineCanvas
            doc={store.doc || doc}
            height={600}
            onClusterTap={handleClusterTap}
            onSelectNode={handleSelectNode}
            onSelectEdge={handleSelectEdge}
            readOnly
            selectedNodeIds={new Set(store.selection.nodeIds)}
            selectedEdgeIds={new Set(store.selection.edgeIds)}
            lockedNodeIds={lockedNodeIds}
            dimmedIds={dimmedIds}
            warningNodeIds={warningNodeIds}
            warningEdgeIds={warningEdgeIds}
            onHoverNode={handleHoverNode}
            onHoverLeave={handleHoverLeave}
            />
            {minimenu && (
                <NodeMinimenu
                position={minimenu}
                nodes={minimenu.nodes}
                onSelect={handleSelect}
                onClose={closeMinimenu}
                />
            )}
            {hoverNode && (
                <EventCardPopup
                node={hoverNode.node}
                edges={store.doc.edges.filter(e => e.from === hoverNode.node.id || e.to === hoverNode.node.id)}
                nodeLabelMap={new Map(store.doc.nodes.map(n => [n.id, n.label]))}
                position={hoverNode.position}
                onCardEnter={handleCardEnter}
                onCardLeave={handleCardLeave}
                />
            )}
            </div>
        ) : (
            /* Editor view (default) */
            <>
            <div className="flex-1 overflow-hidden relative">
            <TimelineCanvas
            doc={store.doc || doc}
            height={600}
            onClusterTap={handleClusterTap}
            onSelectNode={handleSelectNode}
            onSelectEdge={handleSelectEdge}
            onCreateNode={handleCreateNode}
            selectedNodeIds={new Set(store.selection.nodeIds)}
            selectedEdgeIds={new Set(store.selection.edgeIds)}
            lockedNodeIds={lockedNodeIds}
            onToggleSelectNode={handleToggleSelectNode}
            onToggleSelectEdge={handleToggleSelectEdge}
            onMarqueeSelect={handleMarqueeSelect}
            onCreateEdge={handleCreateEdge}
            dimmedIds={dimmedIds}
            warningNodeIds={warningNodeIds}
            warningEdgeIds={warningEdgeIds}
            />
            {pendingEdge && (
                <EdgeCreateDialog
                fromLabel={store.doc.nodes.find((n) => n.id === pendingEdge.fromId)?.label || pendingEdge.fromId}
                toLabel={store.doc.nodes.find((n) => n.id === pendingEdge.toId)?.label || pendingEdge.toId}
                onConfirm={confirmCreateEdge}
                onCancel={() => setPendingEdge(null)}
                />
            )}
            {minimenu && (
                <NodeMinimenu
                position={minimenu}
                nodes={minimenu.nodes}
                onSelect={handleSelect}
                onClose={closeMinimenu}
                />
            )}
            </div>

            <div
            className="border-t border-rule transition-all duration-200 overflow-hidden"
            style={{ height: hasSelection ? (isBatchMode ? 280 : 200) : 32 }}
            >
            {hasSelection ? (
                <InspectorPanel
                nodes={store.selectedNodes}
                edges={store.selectedEdges}
                doc={store.doc}
                dispatch={store.dispatch}
                onClose={store.clearSelection}
                warnings={store.warnings}
                onToggleLock={triggerToggleLock}
                onDelete={triggerDelete}
                />
            ) : (
                <div className="flex h-full items-center justify-center">
                <span className="text-xs text-muted">Inspector — click a node or edge</span>
                </div>
            )}
            </div>
            </>
        )}
        </div>
        </div>

        {/* Delete confirm dialog */}
        {pendingDelete && (
            <DeleteConfirmDialog
            items={pendingDelete.items}
            cascadingEdges={pendingDelete.cascadingEdges}
            onConfirm={confirmDelete}
            onCancel={() => setPendingDelete(null)}
            />
        )}
        {importOpen && (
            <ImportDialog
            currentDoc={store.doc}
            onImport={(incomingDoc, mode, resolutions) => {
                setImportOpen(false);
                if (mode === 'new') {
                    // Call API to create, then setDocument
                    api.importTimeline(incomingDoc).then(({ id }) => {
                        // Navigate to new timeline or setDocument locally
                        store.setDocument(incomingDoc);
                    });
                } else if (mode === 'merge' || mode === 'replace') {
                    const merged = applyResolutions(store.doc, incomingDoc, resolutions);
                    store.setDocument(merged);
                } else if (mode === 'partial') {
                    store.importPartial(incomingDoc.nodes, incomingDoc.edges || []);
                }
            }}
            onCancel={() => setImportOpen(false)}
            />
        )}
        </div>

        {newOpen && (
            <NewTimelineDialog onCreate={handleCreateTimeline} onCancel={() => setNewOpen(false)} />
        )}
        {deleteTarget && (
            <DeleteTimelineDialog
            timeline={deleteTarget}
            referencingTimelines={referencingTimelines}
            onConfirm={() => handleDeleteTimeline(deleteTarget.id)}
            onCancel={() => setDeleteTarget(null)}
            />
        )}
        {pendingSwitch && (
            <SaveBeforeSwitchingDialog
            onSaveAndSwitch={handleSaveAndSwitch}
            onDiscard={handleDiscardAndSwitch}
            onCancel={() => setPendingSwitch(null)}
            />
        )}

        </div>
    );
}
