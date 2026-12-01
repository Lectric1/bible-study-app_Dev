import { useState, useRef, useEffect } from 'react';
import { Download, X } from 'lucide-react';
import {
    downloadTimelineJson,
    downloadCsv,
    downloadMarkdown,
    downloadTemplateJson,
    downloadHtml,
    getSelectionExport,
    downloadText,
} from '../utils/exportUtils.js';

export default function ExportMenu({ doc, view, selectedNodeIds, selectedEdgeIds }) {
    const [open, setOpen] = useState(false);
    const [showPrintDialog, setShowPrintDialog] = useState(false);
    const [generating, setGenerating] = useState(false);
    const ref = useRef(null);
    const hasSelection = (selectedNodeIds?.length || 0) + (selectedEdgeIds?.length || 0) > 0;

    useEffect(() => {
        if (!open) return;
        const handler = (e) => {
            if (ref.current && !ref.current.contains(e.target)) setOpen(false);
        };
            document.addEventListener('mousedown', handler);
            return () => document.removeEventListener('mousedown', handler);
    }, [open]);

    const handleTimelinePdf = async (options) => {
        setShowPrintDialog(false);
        setGenerating(true);
        try {
            const { pdf } = await import('@react-pdf/renderer');
            const { default: TimelinePdf } = await import('./TimelinePdf.jsx');
            const blob = await pdf(<TimelinePdf doc={doc} options={options} />).toBlob();
            const title = (doc.meta?.title || 'timeline').replace(/[^a-z0-9]/gi, '_');
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `${title}.pdf`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
        } catch (err) {
            console.error('PDF generation failed:', err);
        } finally {
            setGenerating(false);
        }
    };

    const handleEventCardPdf = async () => {
        setGenerating(true);
        try {
            const { pdf } = await import('@react-pdf/renderer');
            const { default: EventCardPdf } = await import('./EventCardPdf.jsx');
            const node = doc.nodes.find((n) => n.id === selectedNodeIds[0]);
            if (!node) return;
            const connectedEdges = doc.edges.filter((e) => e.from === node.id || e.to === node.id);
            const nodeLabelMap = new Map(doc.nodes.map((n) => [n.id, n.label]));
            const blob = await pdf(
                <EventCardPdf node={node} edges={connectedEdges} nodeLabelMap={nodeLabelMap} />
            ).toBlob();
            const title = node.label.replace(/[^a-z0-9]/gi, '_');
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `${title}.pdf`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
        } catch (err) {
            console.error('Event card PDF failed:', err);
        } finally {
            setGenerating(false);
        }
    };

    const handleExportSelection = () => {
        const selectedNodes = doc.nodes.filter((n) => selectedNodeIds.includes(n.id));
        const selectedEdges = doc.edges.filter((e) => selectedEdgeIds?.includes(e.id));
        const { nodes, edges } = getSelectionExport(selectedNodes, selectedEdges, doc);
        const data = JSON.stringify({ nodes, edges }, null, 2);
        downloadText(data, 'selection.json', 'application/json');
        setOpen(false);
    };

    const items = [
        { label: 'Timeline (.timeline.json)', action: () => downloadTimelineJson(doc) },
        { label: 'CSV', action: () => downloadCsv(doc) },
        { label: 'Markdown', action: () => downloadMarkdown(doc) },
        { label: 'HTML (self-contained)', action: () => downloadHtml(doc) },
        { label: 'Timeline (PDF)', action: () => setShowPrintDialog(true) },
        ...(selectedNodeIds?.length === 1
        ? [{ label: 'Event Card (PDF)', action: () => handleEventCardPdf() }]
        : []),
        { label: 'Template (.template.json)', action: () => downloadTemplateJson(doc) },
    ];

    const handleExport = (action) => {
        action();
        setOpen(false);
    };

    return (
        <>
        <div className="relative shrink-0" ref={ref}>
        <button
        onClick={() => setOpen(!open)}
        className="p-1 rounded transition-colors text-parchment hover:bg-ink/30"
        title="Export"
        disabled={generating}
        >
        <Download size={14} />
        </button>

        {open && (
            <div className="absolute left-0 top-full mt-1 z-50 min-w-52 bg-panel border border-rule rounded shadow-lg py-1">
            <div className="flex items-center justify-between px-3 py-1.5 border-b border-rule">
            <span className="text-xs text-muted">Export</span>
            <button onClick={() => setOpen(false)} className="text-muted hover:text-parchment">
            <X size={12} />
            </button>
            </div>
            {items.map((item) => (
                <button
                key={item.label}
                onClick={() => handleExport(item.action)}
                className="block w-full text-left px-3 py-1.5 text-xs text-parchment hover:bg-ink/30 transition-colors"
                >
                {item.label}
                </button>
            ))}
            {hasSelection && (
                <button
                onClick={handleExportSelection}
                className="block w-full text-left px-3 py-1.5 text-xs text-parchment hover:bg-ink/30 transition-colors"
                >
                Export Selection (JSON)
                </button>
            )}
            </div>
        )}
        </div>

        {showPrintDialog && (
            <PrintDialogLazy
            doc={doc}
            onConfirm={handleTimelinePdf}
            onCancel={() => setShowPrintDialog(false)}
            />
        )}
        </>
    );
}

// Lazy-load PrintDialog to avoid pulling react-pdf into the main bundle
function PrintDialogLazy(props) {
    const [Component, setComponent] = useState(null);

    useEffect(() => {
        import('./PrintDialog.jsx').then((mod) => setComponent(mod.default));
    }, []);

    if (!Component) return null;
    return <Component {...props} />;
}
