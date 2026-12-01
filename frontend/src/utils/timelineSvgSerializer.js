// Pure function: generates an SVG string replicating TimelineCanvas layout.
// No interactivity — static render at a fixed scale.

import {
    buildContainmentTree, computeLODLevel, cullNodes,
    getEdgeColor, assignTracks, computeGaps,
    timeTicks, formatYear, getKindFill,
} from './timelineUtils.js';

const LANE_HEIGHT = 60;
const AXIS_HEIGHT = 30;
const PADDING = { top: 20, right: 40, bottom: AXIS_HEIGHT + 10, left: 40 };

const LINE_STYLES = {
    person:    { width: 2, opacity: 1,   dash: null },
    span:      { width: 4, opacity: 1,   dash: null },
    covenant:  { width: 3, opacity: 1,   dash: '6,3' },
    political: { width: 3, opacity: 1,   dash: null },
    period:    { width: 6, opacity: 0.4, dash: null },
};

const ICON_KINDS = new Set(['event', 'place', 'book', 'theme']);
const MONTH_IN_YEARS = 1 / 12;

// Lucide icon SVG path data (24x24 viewBox)
const ICON_PATHS = {
    Zap: '<path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/>',
    MapPin: '<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>',
    BookOpen: '<path d="M12 7v14"/><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/>',
    Sparkles: '<path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/>',
};

const ICON_MAP = {
    event: 'Zap',
    place: 'MapPin',
    book: 'BookOpen',
    theme: 'Sparkles',
};

const KIND_ORDER = { period: 0, political: 1, span: 2, covenant: 3, person: 4, event: 5, book: 5, theme: 5, place: 5 };
const MIN_ICON_SPACING = 30;
const CLUSTER_RADIUS = 22;

// B&W color mapping
function toGrayscale(hex) {
    if (!hex || hex === 'none' || hex === 'transparent') return hex;
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    const gray = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
    const s = gray.toString(16).padStart(2, '0');
    return `#${s}${s}${s}`;
}

function esc(str) {
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

export function docToTimelineSvg(doc, options = {}) {
    const {
        width = 1200,
        height = 600,
        blackAndWhite = false,
        trackFilter = null, // array of track IDs or null
    } = options;

    const [yearStart, yearEnd] = doc.meta.yearRange || [-5000, 100];

    // Linear scale: year → x pixel
    const xScale = (year) =>
        PADDING.left + ((year - yearStart) / (yearEnd - yearStart)) * (width - PADDING.left - PADDING.right);

    // Track assignment
    const trackAssignment = assignTracks(doc.nodes, doc.display);

    // Containment tree + culling (at this width, ppy is fixed)
    const containmentTree = buildContainmentTree(doc.nodes, doc.edges);
    const ppy = xScale(1) - xScale(0);
    const visibleIds = cullNodes(doc.nodes, containmentTree, ppy);
    const lod = computeLODLevel(ppy);
    const showLabels = lod === 'near' || lod === 'close';

    // Visible nodes
    const visibleNodes = doc.nodes.filter((n) => visibleIds.has(n.id));

    // Tracks
    const allTracks = (doc.display?.tracks || [])
        .filter((t) => !trackFilter || trackFilter.includes(t.id))
        .map((t, i) => ({ id: t.id, label: t.label, color: t.color, index: i }));
    allTracks.push({ id: '__default', label: '', color: '#f3f4f6', index: allTracks.length });

    const nodeMap = new Map(doc.nodes.map((n) => [n.id, n]));

    // ─── Compute Y positions (same algorithm as canvas) ────────────────────
    const trackNodes = new Map();
    for (const n of visibleNodes) {
        if (n.time?.derived?.start == null) continue;
        const idx = trackAssignment.get(n.id) || 0;
        if (!trackNodes.has(idx)) trackNodes.set(idx, []);
        trackNodes.get(idx).push(n);
    }

    const yPositions = new Map();
    for (const [trackIdx, nodes] of trackNodes) {
        const laneTop = PADDING.top + trackIdx * LANE_HEIGHT;
        const laneCenter = laneTop + LANE_HEIGHT / 2;
        const spacing = 14;

        const lineNodes = nodes.filter((n) => !ICON_KINDS.has(n.kind));
        const iconNodes = nodes.filter((n) => ICON_KINDS.has(n.kind));

        lineNodes.sort((a, b) => (KIND_ORDER[a.kind] ?? 5) - (KIND_ORDER[b.kind] ?? 5));
        const lineStart = laneCenter - ((lineNodes.length - 1) * spacing) / 2;
        lineNodes.forEach((n, i) => {
            yPositions.set(n.id, lineStart + i * spacing);
        });

        iconNodes.sort((a, b) => xScale(a.time.derived.start) - xScale(b.time.derived.start));
        const rows = [];
        for (const n of iconNodes) {
            const x = xScale(n.time.derived.start);
            const placed = rows.some((row) =>
                row.every((r) => Math.abs(xScale(r.time.derived.start) - x) >= MIN_ICON_SPACING)
            );
            if (placed) {
                rows.find((row) =>
                    row.every((r) => Math.abs(xScale(r.time.derived.start) - x) >= MIN_ICON_SPACING)
                ).push(n);
            } else {
                rows.push([n]);
            }
        }
        const iconStart = laneCenter - ((rows.length - 1) * spacing) / 2;
        rows.forEach((row, i) => {
            row.forEach((n) => yPositions.set(n.id, iconStart + i * spacing));
        });
    }

    // ─── Build SVG string ──────────────────────────────────────────────────
    const parts = [];

    parts.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`);
    parts.push(`<defs><clipPath id="clip"><rect x="${PADDING.left}" y="0" width="${width - PADDING.left - PADDING.right}" height="${height}"/></clipPath></defs>`);
    parts.push(`<g clip-path="url(#clip)">`);

    // Track lanes
    for (const t of allTracks) {
        const laneY = PADDING.top + t.index * LANE_HEIGHT;
        const fillColor = blackAndWhite ? '#e5e5e5' : t.color + '22';
        const strokeColor = blackAndWhite ? '#999' : t.color;
        parts.push(`<rect x="${PADDING.left}" y="${laneY}" width="${width - PADDING.left - PADDING.right}" height="${LANE_HEIGHT}" fill="${fillColor}" stroke="${strokeColor}" stroke-width="0.5" rx="4" shape-rendering="crispEdges"/>`);
        if (t.label) {
            parts.push(`<text x="${PADDING.left + 8}" y="${laneY + 14}" font-size="11" fill="#6b7280">${esc(t.label)}</text>`);
        }
    }

    // ─── Edges (rendered before nodes so nodes are on top) ─────────────────
    if (lod === 'near' || lod === 'close') {
        const visibleEdges = doc.edges.filter((e) => visibleIds.has(e.from) && visibleIds.has(e.to));
        for (const e of visibleEdges) {
            const from = nodeMap.get(e.from);
            const to = nodeMap.get(e.to);
            if (!from?.time?.derived || !to?.time?.derived) continue;
            const x1 = xScale(from.time.derived.start);
            const x2 = xScale(to.time.derived.start);
            const y1 = yPositions.get(e.from) ?? (PADDING.top + (trackAssignment.get(e.from) || 0) * LANE_HEIGHT + LANE_HEIGHT / 2);
            const y2 = yPositions.get(e.to) ?? (PADDING.top + (trackAssignment.get(e.to) || 0) * LANE_HEIGHT + LANE_HEIGHT / 2);
            const mx = (x1 + x2) / 2;
            let color = e.color || getEdgeColor(e);
            if (blackAndWhite) color = toGrayscale(color);
            parts.push(`<path d="M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}" fill="none" stroke="${color}" stroke-width="1.5" shape-rendering="geometricPrecision"/>`);
        }
    }

    // ─── Nodes ─────────────────────────────────────────────────────────────
    for (const n of visibleNodes) {
        const t = n.time?.derived;
        if (!t) continue;
        const y = yPositions.get(n.id) ?? (PADDING.top + (trackAssignment.get(n.id) || 0) * LANE_HEIGHT + LANE_HEIGHT / 2);
        const x1 = xScale(t.start);
        const x2 = t.end != null ? xScale(t.end) : null;
        let fill = getKindFill(n.kind);
        if (blackAndWhite) fill = toGrayscale(fill);

        // Line kinds
        if (LINE_STYLES[n.kind]) {
            const style = LINE_STYLES[n.kind];
            if (x2 != null && x2 > x1) {
                const dashAttr = style.dash ? ` stroke-dasharray="${style.dash}"` : '';
                parts.push(`<line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" stroke="${fill}" stroke-width="${style.width}" opacity="${style.opacity}"${dashAttr} stroke-linecap="round" shape-rendering="crispEdges"/>`);
            } else {
                parts.push(`<circle cx="${x1}" cy="${y}" r="3" fill="${fill}" opacity="${style.opacity}"/>`);
            }
        }

        // Icon kinds
        if (ICON_KINDS.has(n.kind)) {
            // Span line for icons with duration
            if (t.end != null && (t.end - t.start) > MONTH_IN_YEARS) {
                parts.push(`<line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" stroke="${fill}" stroke-width="2" opacity="0.6" stroke-linecap="round"/>`);
            }
            const iconName = ICON_MAP[n.kind];
            const iconSize = Math.max(12, Math.min(28, ppy * 0.8));
            const half = iconSize / 2;
            const pathData = ICON_PATHS[iconName];
            parts.push(`<g transform="translate(${x1 - half},${y - half}) scale(${iconSize / 24})">${pathData.replace(/stroke="[^"]*"/g, `stroke="${fill}"`).replace(/fill="[^"]*"/g, 'fill="none"')}</g>`);
        }

        // Label
        if (showLabels) {
            const labelX = (x2 != null && x2 > x1) ? x2 + 6 : x1 + 8;
            parts.push(`<text x="${labelX}" y="${y + 4}" font-size="10" fill="#374151">${esc(n.label)}</text>`);
        }
    }

    // ─── Gaps ──────────────────────────────────────────────────────────────
    if (lod === 'near' || lod === 'close') {
        const sortedNodes = [...visibleNodes]
            .filter((n) => n.time?.derived?.start != null)
            .sort((a, b) => a.time.derived.start - b.time.derived.start);
        const gaps = computeGaps(sortedNodes);
        for (const gap of gaps) {
            const a = nodeMap.get(gap.fromId);
            const b = nodeMap.get(gap.toId);
            if (!a?.time?.derived || !b?.time?.derived) continue;
            const gx1 = xScale(a.time.derived.end ?? a.time.derived.start);
            const gx2 = xScale(b.time.derived.start);
            const gx = (gx1 + gx2) / 2;
            parts.push(`<text x="${gx}" y="${PADDING.top + 12}" text-anchor="middle" font-size="9" fill="#9ca3af">+${gap.gapYears} yr</text>`);
        }
    }

    parts.push(`</g>`); // close clip group

    // ─── Axis ──────────────────────────────────────────────────────────────
    const axisY = height - PADDING.bottom + 10;
    parts.push(`<line x1="${PADDING.left}" x2="${width - PADDING.right}" y1="${axisY}" y2="${axisY}" stroke="#d1d5db" stroke-width="1"/>`);
    const ticks = timeTicks(yearStart, yearEnd);
    for (const tick of ticks) {
        const tx = xScale(tick);
        if (tx < PADDING.left || tx > width - PADDING.right) continue;
        parts.push(`<line x1="${tx}" x2="${tx}" y1="${axisY}" y2="${axisY + 5}" stroke="#9ca3af"/>`);
        parts.push(`<text x="${tx}" y="${axisY + 16}" text-anchor="middle" font-size="10" fill="#6b7280">${esc(formatYear(tick))}</text>`);
    }

    parts.push(`</svg>`);
    return parts.join('\n');
}
