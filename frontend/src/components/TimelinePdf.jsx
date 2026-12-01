// @react-pdf/renderer component for timeline PDF export.
// Lazy-loaded via dynamic import. NOT part of the main bundle.

import React from 'react';
import {
    Document, Page, View, Text, StyleSheet,
    Svg, G, Rect, Circle, Line, Path, Defs, ClipPath,
} from '@react-pdf/renderer';
import {
    buildContainmentTree, computeLODLevel, cullNodes,
    getEdgeColor, assignTracks, computeGaps,
    timeTicks, formatYear, getKindFill,
} from '../utils/timelineUtils.js';
import { getCardSections } from '../utils/cardSections.js';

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
const KIND_ORDER = { period: 0, political: 1, span: 2, covenant: 3, person: 4, event: 5, book: 5, theme: 5, place: 5 };
const MIN_ICON_SPACING = 30;

// Lucide icon path data (24x24 viewBox)
const ICON_PATHS = {
    Zap: 'M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z',
    MapPin: 'M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0',
    BookOpen: 'M12 7v14M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z',
    Sparkles: 'M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z',
};

const ICON_MAP = { event: 'Zap', place: 'MapPin', book: 'BookOpen', theme: 'Sparkles' };

function toGrayscale(hex) {
    if (!hex || hex === 'none' || hex === 'transparent') return hex;
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    const gray = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
    const s = gray.toString(16).padStart(2, '0');
    return `#${s}${s}${s}`;
}

// ─── Derivation appendix page ────────────────────────────────────────────────

function DerivationPage({ nodes, bw }) {
    const withDerivation = nodes.filter((n) => n.time?.derivation?.steps?.length);
    if (!withDerivation.length) return null;

    return (
        <Page size="A4" orientation="landscape" style={styles.page}>
            <Text style={styles.pageTitle}>Derivation Appendix</Text>
            <View style={styles.appendixList}>
                {withDerivation.map((node) => (
                    <View key={node.id} style={styles.appendixItem}>
                        <Text style={[styles.appendixNodeLabel, bw && { color: '#000' }]}>
                            {node.label} ({node.kind})
                        </Text>
                        {node.time.derivation.steps.map((step, i) => (
                            <Text key={i} style={styles.appendixStep}>
                                {i + 1}. {step}
                            </Text>
                        ))}
                        {node.time.derivation.sources?.length > 0 && (
                            <Text style={styles.appendixSources}>
                                Sources: {node.time.derivation.sources.join('; ')}
                            </Text>
                        )}
                    </View>
                ))}
            </View>
        </Page>
    );
}

// ─── Main component ──────────────────────────────────────────────────────────

export default function TimelinePdf({ doc, options = {} }) {
    const {
        blackAndWhite = false,
        trackFilter = null,
        includeDerivation = false,
    } = options;

    const [yearStart, yearEnd] = doc.meta.yearRange || [-5000, 100];
    const width = 1100;
    const height = 700;

    const xScale = (year) =>
        PADDING.left + ((year - yearStart) / (yearEnd - yearStart)) * (width - PADDING.left - PADDING.right);

    const trackAssignment = assignTracks(doc.nodes, doc.display);
    const containmentTree = buildContainmentTree(doc.nodes, doc.edges);
    const ppy = xScale(1) - xScale(0);
    const visibleIds = cullNodes(doc.nodes, containmentTree, ppy);
    const lod = computeLODLevel(ppy);
    const showLabels = lod === 'near' || lod === 'close';

    const visibleNodes = doc.nodes.filter((n) => visibleIds.has(n.id));
    const nodeMap = new Map(doc.nodes.map((n) => [n.id, n]));

    // Tracks
    const allTracks = (doc.display?.tracks || [])
        .filter((t) => !trackFilter || trackFilter.includes(t.id))
        .map((t, i) => ({ id: t.id, label: t.label, color: t.color, index: i }));
    allTracks.push({ id: '__default', label: '', color: '#f3f4f6', index: allTracks.length });

    // Y positions (same algorithm as canvas)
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
        lineNodes.forEach((n, i) => yPositions.set(n.id, lineStart + i * spacing));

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

    // Color helper
    const color = (c) => blackAndWhite ? toGrayscale(c) : c;

    // ─── Render ──────────────────────────────────────────────────────────────

    return (
        <Document title={doc.meta?.title || 'Timeline'} author={doc.meta?.author}>
            <Page size="A4" orientation="landscape" style={styles.page}>
                <Text style={styles.title}>{doc.meta?.title || 'Untitled Timeline'}</Text>
                <Text style={styles.meta}>
                    {doc.meta?.author ? `${doc.meta.author} · ` : ''}
                    {doc.meta?.yearRange ? `${doc.meta.yearRange[0]} – ${doc.meta.yearRange[1]}` : ''}
                    {doc.meta?.defaultChronology ? ` · ${doc.meta.defaultChronology}` : ''}
                </Text>

                <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
                    <Defs>
                        <ClipPath id="clip">
                            <Rect
                                x={PADDING.left} y={0}
                                width={width - PADDING.left - PADDING.right}
                                height={height}
                            />
                        </ClipPath>
                    </Defs>

                    <G clipPath="url(#clip)">
                        {/* Track lanes */}
                        {allTracks.map((t) => {
                            const laneY = PADDING.top + t.index * LANE_HEIGHT;
                            return (
                                <G key={t.id}>
                                    <Rect
                                        x={PADDING.left} y={laneY}
                                        width={width - PADDING.left - PADDING.right}
                                        height={LANE_HEIGHT}
                                        fill={blackAndWhite ? '#e5e5e5' : t.color + '22'}
                                        stroke={blackAndWhite ? '#999' : t.color}
                                        strokeWidth={0.5}
                                        rx={4}
                                    />
                                    {t.label && (
                                        <Text x={PADDING.left + 8} y={laneY + 14} fontSize={11} fill="#6b7280">
                                            {t.label}
                                        </Text>
                                    )}
                                </G>
                            );
                        })}

                        {/* Edges */}
                        {(lod === 'near' || lod === 'close') && doc.edges
                            .filter((e) => visibleIds.has(e.from) && visibleIds.has(e.to))
                            .map((e) => {
                                const from = nodeMap.get(e.from);
                                const to = nodeMap.get(e.to);
                                if (!from?.time?.derived || !to?.time?.derived) return null;
                                const x1 = xScale(from.time.derived.start);
                                const x2 = xScale(to.time.derived.start);
                                const y1 = yPositions.get(e.from) ?? (PADDING.top + (trackAssignment.get(e.from) || 0) * LANE_HEIGHT + LANE_HEIGHT / 2);
                                const y2 = yPositions.get(e.to) ?? (PADDING.top + (trackAssignment.get(e.to) || 0) * LANE_HEIGHT + LANE_HEIGHT / 2);
                                const mx = (x1 + x2) / 2;
                                return (
                                    <Path
                                        key={e.id}
                                        d={`M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`}
                                        fill="none"
                                        stroke={color(e.color || getEdgeColor(e))}
                                        strokeWidth={1.5}
                                    />
                                );
                            })}

                        {/* Nodes */}
                        {visibleNodes.map((n) => {
                            const t = n.time?.derived;
                            if (!t) return null;
                            const y = yPositions.get(n.id) ?? (PADDING.top + (trackAssignment.get(n.id) || 0) * LANE_HEIGHT + LANE_HEIGHT / 2);
                            const x1 = xScale(t.start);
                            const x2 = t.end != null ? xScale(t.end) : null;
                            const fill = color(getKindFill(n.kind));

                            return (
                                <G key={n.id}>
                                    {/* Line kinds */}
                                    {LINE_STYLES[n.kind] && (
                                        x2 != null && x2 > x1 ? (
                                            <Line
                                                x1={x1} y1={y} x2={x2} y2={y}
                                                stroke={fill}
                                                strokeWidth={LINE_STYLES[n.kind].width}
                                                opacity={LINE_STYLES[n.kind].opacity}
                                                strokeDasharray={LINE_STYLES[n.kind].dash}
                                                strokeLinecap="round"
                                            />
                                        ) : (
                                            <Circle cx={x1} cy={y} r={3} fill={fill} opacity={LINE_STYLES[n.kind].opacity} />
                                        )
                                    )}

                                    {/* Icon kinds */}
                                    {ICON_KINDS.has(n.kind) && (
                                        <>
                                            {t.end != null && (t.end - t.start) > MONTH_IN_YEARS && (
                                                <Line x1={x1} y1={y} x2={x2} y2={y} stroke={fill} strokeWidth={2} opacity={0.6} strokeLinecap="round" />
                                            )}
                                            <G transform={`translate(${x1 - 6},${y - 6}) scale(0.5)`}>
                                                <Path d={ICON_PATHS[ICON_MAP[n.kind]]} fill="none" stroke={fill} strokeWidth={2} />
                                            </G>
                                        </>
                                    )}

                                    {/* Label */}
                                    {showLabels && (
                                        <Text
                                            x={(x2 != null && x2 > x1) ? x2 + 6 : x1 + 8}
                                            y={y + 4}
                                            fontSize={10}
                                            fill="#374151"
                                        >
                                            {n.label}
                                        </Text>
                                    )}
                                </G>
                            );
                        })}

                        {/* Gaps */}
                        {(lod === 'near' || lod === 'close') && (() => {
                            const sorted = [...visibleNodes]
                                .filter((n) => n.time?.derived?.start != null)
                                .sort((a, b) => a.time.derived.start - b.time.derived.start);
                            const gaps = computeGaps(sorted);
                            return gaps.map((gap) => {
                                const a = nodeMap.get(gap.fromId);
                                const b = nodeMap.get(gap.toId);
                                if (!a?.time?.derived || !b?.time?.derived) return null;
                                const gx1 = xScale(a.time.derived.end ?? a.time.derived.start);
                                const gx2 = xScale(b.time.derived.start);
                                return (
                                    <Text
                                        key={gap.fromId + gap.toId}
                                        x={(gx1 + gx2) / 2}
                                        y={PADDING.top + 12}
                                        textAnchor="middle"
                                        fontSize={9}
                                        fill="#9ca3af"
                                    >
                                        {`+${gap.gapYears} yr`}
                                    </Text>
                                );
                            });
                        })()}
                    </G>

                    {/* Axis */}
                    {(() => {
                        const axisY = height - PADDING.bottom + 10;
                        const ticks = timeTicks(yearStart, yearEnd);
                        return (
                            <G>
                                <Line x1={PADDING.left} x2={width - PADDING.right} y1={axisY} y2={axisY} stroke="#d1d5db" strokeWidth={1} />
                                {ticks.map((tick) => {
                                    const tx = xScale(tick);
                                    if (tx < PADDING.left || tx > width - PADDING.right) return null;
                                    return (
                                        <G key={tick}>
                                            <Line x1={tx} x2={tx} y1={axisY} y2={axisY + 5} stroke="#9ca3af" />
                                            <Text x={tx} y={axisY + 16} textAnchor="middle" fontSize={10} fill="#6b7280">
                                                {formatYear(tick)}
                                            </Text>
                                        </G>
                                    );
                                })}
                            </G>
                        );
                    })()}
                </Svg>
            </Page>

            {/* Derivation appendix */}
            {includeDerivation && <DerivationPage nodes={doc.nodes} bw={blackAndWhite} />}
        </Document>
    );
}

// ─── Styles ──────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
    page: {
        padding: 30,
        backgroundColor: '#ffffff',
        flexDirection: 'column',
    },
    title: {
        fontSize: 18,
        marginBottom: 4,
        color: '#1a1a1a',
    },
    meta: {
        fontSize: 10,
        color: '#6b7280',
        marginBottom: 12,
    },
    pageTitle: {
        fontSize: 16,
        marginBottom: 12,
        color: '#1a1a1a',
    },
    appendixList: {
        flex: 1,
        gap: 8,
    },
    appendixItem: {
        marginBottom: 8,
        borderBottomWidth: 1,
        borderBottomColor: '#e5e5e5',
        paddingBottom: 6,
    },
    appendixNodeLabel: {
        fontSize: 11,
        fontWeight: 'bold',
        marginBottom: 2,
    },
    appendixStep: {
        fontSize: 9,
        color: '#374151',
        marginBottom: 1,
    },
    appendixSources: {
        fontSize: 9,
        color: '#6b7280',
        marginTop: 2,
    },
});
