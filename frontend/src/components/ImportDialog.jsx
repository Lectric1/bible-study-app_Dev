// frontend/src/components/ImportDialog.jsx
import { useState, useRef, useCallback } from 'react';
import { X, Upload, FileJson, AlertTriangle, Check, XCircle } from 'lucide-react';
import { importTimeline, importPartial } from '../utils/importUtils.js';
import { computeConflicts } from '../utils/conflictUtils.js';
import ConflictDialog from './ConflictDialog.jsx';

export default function ImportDialog({ currentDoc, onImport, onCancel }) {
    const [file, setFile] = useState(null);
    const [result, setResult] = useState(null);
    const [mode, setMode] = useState('new'); // 'new' | 'merge' | 'replace'
    const [conflicts, setConflicts] = useState(null);
    const [replaceConfirm, setReplaceConfirm] = useState(false);
    const [dragOver, setDragOver] = useState(false);
    const fileInputRef = useRef(null);

    const isPartial = result?.format === 'partial';
    const hasErrors = result && !result.ok;
    const isReady = result && result.ok;

    const handleFile = useCallback((f) => {
        if (!f) return;
        setFile(f);
        const reader = new FileReader();
        reader.onload = (e) => {
            const text = e.target.result;
            const size = f.size;
            // Try full first, then partial
            const fullResult = importTimeline(text, size);
            if (fullResult.ok || (fullResult.errors.length && fullResult.errors[0].message.includes('partial'))) {
                const partialResult = importPartial(text, size, currentDoc?.nodes?.map((n) => n.id) || []);
                setResult(partialResult.ok ? partialResult : fullResult);
            } else {
                setResult(fullResult);
            }
        };
        reader.readAsText(f);
    }, [currentDoc]);

    const handleDrop = useCallback((e) => {
        e.preventDefault();
        setDragOver(false);
        const f = e.dataTransfer.files?.[0];
        if (f && f.name.endsWith('.json')) handleFile(f);
    }, [handleFile]);

        const handleDragOver = useCallback((e) => {
            e.preventDefault();
            if (e.dataTransfer.types.includes('Files')) setDragOver(true);
        }, []);

            const handleDragLeave = useCallback((e) => {
                e.preventDefault();
                setDragOver(false);
            }, []);

            function handleModeSelect(selectedMode) {
                setMode(selectedMode);
                if (selectedMode === 'merge' && result?.ok) {
                    const incomingDoc = result.doc;
                    const c = computeConflicts(currentDoc, incomingDoc);
                    if (c.length) {
                        setConflicts(c);
                    } else {
                        // No conflicts — just merge (insert new items)
                        onImport(incomingDoc, 'merge', []);
                    }
                } else if (selectedMode === 'replace') {
                    setReplaceConfirm(true);
                } else {
                    // 'new' — import directly
                    onImport(result.doc, 'new', []);
                }
            }

            function handleConflictsResolved(resolutions) {
                onImport(result.doc, 'merge', resolutions);
            }

            function handleReplaceConfirm() {
                // Auto-resolve all as incoming
                const resolutions = conflicts?.map((c) => ({
                    ...c,
                    fields: c.fields.map((f) => ({ ...f, useIncoming: true })),
                                                           choice: c.hardConflict ? 'incoming' : undefined,
                })) || [];
                onImport(result.doc, 'replace', resolutions);
            }

            // ─── Conflict dialog (rendered on top) ─────────────────────────────────────
            if (conflicts) {
                return (
                    <ConflictDialog
                    conflicts={conflicts}
                    onResolve={handleConflictsResolved}
                    onCancel={() => setConflicts(null)}
                    />
                );
            }

            // ─── Replace confirmation ──────────────────────────────────────────────────
            if (replaceConfirm) {
                const nodeCount = result.doc.nodes.length;
                const edgeCount = result.doc.edges.length;
                return (
                    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/60">
                    <div className="bg-panel border border-rule rounded max-w-md w-full mx-4 p-6">
                    <h2 className="font-display text-parchment mb-3">Replace Timeline</h2>
                    <p className="text-muted text-sm mb-4">
                    This will overwrite <span className="text-parchment">{nodeCount} nodes</span> and{' '}
                    <span className="text-parchment">{edgeCount} edges</span>. Continue?
                    </p>
                    <div className="flex justify-end gap-3">
                    <button onClick={() => setReplaceConfirm(false)} className="text-muted hover:text-parchment text-sm px-3 py-1.5">
                    Cancel
                    </button>
                    <button
                    onClick={handleReplaceConfirm}
                    className="bg-brass/10 text-brass border border-brass/30 rounded px-3 py-1.5 text-sm hover:bg-brass/20"
                    >
                    Replace
                    </button>
                    </div>
                    </div>
                    </div>
                );
            }

            // ─── Main dialog ───────────────────────────────────────────────────────────
            return (
                <div
                className="fixed inset-0 z-50 flex items-center justify-center bg-ink/60"
                onDrop={handleDrop}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                >
                <div className={`bg-panel border rounded max-w-lg w-full mx-4 p-6 transition-colors ${dragOver ? 'border-brass' : 'border-rule'}`}>
                {/* Header */}
                <div className="flex items-center justify-between mb-4">
                <h2 className="font-display text-parchment">Import Timeline</h2>
                <button onClick={onCancel} className="text-muted hover:text-parchment">
                <X size={18} />
                </button>
                </div>

                {/* Drop zone / file picker */}
                {!file && (
                    <div
                    className="border-2 border-dashed border-rule rounded p-8 text-center cursor-pointer hover:border-brass/50 transition-colors"
                    onClick={() => fileInputRef.current?.click()}
                    >
                    <FileJson size={32} className="mx-auto text-muted mb-2" />
                    <p className="text-parchment text-sm">Drop a .json file here or click to browse</p>
                    <p className="text-muted text-micro mt-1">Full timeline or partial (nodes/edges)</p>
                    </div>
                )}
                <input
                ref={fileInputRef}
                type="file"
                accept=".json"
                className="hidden"
                onChange={(e) => handleFile(e.target.files?.[0])}
                />

                {/* File selected */}
                {file && (
                    <div className="flex items-center gap-2 mb-4">
                    <FileJson size={16} className="text-brass" />
                    <span className="text-parchment text-sm">{file.name}</span>
                    <span className="text-muted text-micro">({(file.size / 1024).toFixed(1)} KB)</span>
                    </div>
                )}

                {/* Errors */}
                {hasErrors && (
                    <div className="space-y-2 mb-4">
                    {result.errors.map((err, i) => (
                        <div key={i} className="flex items-start gap-2 text-sm">
                        <XCircle size={14} className="text-red-500 mt-0.5 shrink-0" />
                        <span className="text-parchment">{err.message}</span>
                        </div>
                    ))}
                    </div>
                )}

                {/* Warnings */}
                {isReady && result.warnings.length > 0 && (
                    <div className="space-y-1 mb-4">
                    {result.warnings.map((w, i) => (
                        <div key={i} className="flex items-start gap-2 text-sm">
                        <AlertTriangle size={14} className="text-brass mt-0.5 shrink-0" />
                        <span className="text-muted">{w.message}</span>
                        </div>
                    ))}
                    </div>
                )}

                {/* Success summary */}
                {isReady && (
                    <div className="flex items-center gap-2 mb-4">
                    <Check size={14} className="text-green-600" />
                    <span className="text-parchment text-sm">
                    {result.doc.nodes.length} nodes, {result.doc.edges.length} edges
                    {isPartial ? ' (partial)' : ''}
                    </span>
                    </div>
                )}

                {/* Mode selector (full timeline only) */}
                {isReady && !isPartial && (
                    <div className="space-y-2">
                    <p className="text-label text-parchment text-sm mb-2">Import as:</p>
                    <div className="flex gap-3">
                    <button
                    onClick={() => handleModeSelect('new')}
                    className="flex-1 border border-rule rounded px-3 py-2 text-sm text-parchment hover:border-brass/50 transition-colors"
                    >
                    New timeline
                    </button>
                    <button
                    onClick={() => handleModeSelect('merge')}
                    className="flex-1 border border-rule rounded px-3 py-2 text-sm text-parchment hover:border-brass/50 transition-colors"
                    >
                    Merge into current
                    </button>
                    <button
                    onClick={() => handleModeSelect('replace')}
                    className="flex-1 border border-rule rounded px-3 py-2 text-sm text-parchment hover:border-brass/50 transition-colors"
                    >
                    Replace
                    </button>
                    </div>
                    </div>
                )}

                {/* Partial: direct import button */}
                {isReady && isPartial && (
                    <button
                    onClick={() => onImport(result.doc, 'partial', [])}
                    className="w-full flex items-center justify-center gap-2 bg-brass/10 text-brass border border-brass/30 rounded px-3 py-2 text-sm hover:bg-brass/20"
                    >
                    <Upload size={14} />
                    Import nodes/edges
                    </button>
                )}
                </div>
                </div>
            );
}
