import { nodesToCsv, edgesToCsv } from './csvUtils.js';
import { docToMarkdown } from './markdownSerializer.js';

import { docToHtml } from './htmlSerializer.js';

export function downloadHtml(doc, options) {
    const html = docToHtml(doc, options);
    const title = (doc.meta?.title || 'timeline').replace(/[^a-z0-9]/gi, '_');
    downloadText(html, `${title}.html`, 'text/html');
}

// ─── Generic download helper ─────────────────────────────────────────────────

function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

export function downloadText(content, filename, mime = 'text/plain') {
    downloadBlob(new Blob([content], { type: `${mime};charset=utf-8` }), filename);
}

// ─── A: .timeline.json ───────────────────────────────────────────────────────

export function downloadTimelineJson(doc) {
    const json = JSON.stringify(doc, null, 2);
    const title = (doc.meta?.title || 'timeline').replace(/[^a-z0-9]/gi, '_');
    downloadText(json, `${title}.timeline.json`, 'application/json');
}

// ─── B: CSV (reuses csvUtils) ────────────────────────────────────────────────



export function downloadCsv(doc) {
    const nodesCsv = nodesToCsv(doc.nodes);
    const edgesCsv = edgesToCsv(doc.edges);
    const combined = `# Nodes\n${nodesCsv}\n\n# Edges\n${edgesCsv}`;
    const title = (doc.meta?.title || 'timeline').replace(/[^a-z0-9]/gi, '_');
    downloadText(combined, `${title}.csv`, 'text/csv');
}

// ─── B: Markdown ─────────────────────────────────────────────────────────────



export function downloadMarkdown(doc) {
    const md = docToMarkdown(doc);
    const title = (doc.meta?.title || 'timeline').replace(/[^a-z0-9]/gi, '_');
    downloadText(md, `${title}.md`, 'text/markdown');
}

// ─── D: Graph → PNG ──────────────────────────────────────────────────────────

export function downloadGraphPng(canvas) {
    if (!canvas) return;
    canvas.toBlob((blob) => {
        if (blob) {
            const title = 'graph';
            downloadBlob(blob, `${title}.png`);
        }
    }, 'image/png');
}

// ─── G: .template.json ───────────────────────────────────────────────────────

export function docToTemplate(doc, { name, description, tags } = {}) {
    return {
        id: `tpl-${Date.now()}`,
        name: name || doc.meta?.title || 'Untitled Template',
        description,
        schemaVersion: doc.meta?.schemaVersion || 1,
        nodes: doc.nodes,
        edges: doc.edges,
        display: doc.display,
        tags: tags || [],
    };
}

export function downloadTemplateJson(doc, options) {
    const tpl = docToTemplate(doc, options);
    const json = JSON.stringify(tpl, null, 2);
    const name = (tpl.name || 'template').replace(/[^a-z0-9]/gi, '_');
    downloadText(json, `${name}.template.json`, 'application/json');
}


export function getSelectionExport(selectedNodes, selectedEdges, doc) {
    const nodeIds = new Set(selectedNodes.map((n) => n.id));
    const edges = doc.edges.filter((e) => nodeIds.has(e.from) && nodeIds.has(e.to));
    // Include explicitly selected edges too
    for (const e of selectedEdges) {
        if (!edges.find((x) => x.id === e.id)) edges.push(e);
    }
    return { nodes: selectedNodes, edges };
}
