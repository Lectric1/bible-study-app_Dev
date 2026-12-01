// frontend/src/utils/markdownSerializer.js

const KIND_LABELS = {
    event: 'Event',
    span: 'Span',
    person: 'Person',
    place: 'Place',
    covenant: 'Covenant',
    book: 'Book',
    political: 'Political',
    theme: 'Theme',
    period: 'Period',
};

function formatTime(node) {
    const t = node.time;
    if (!t) return '';
    const parts = [];
    if (t.anchor) parts.push(t.anchor);
    if (t.derived?.start != null) {
        parts.push(`(${t.derived.start}${t.derived.chronology ? ` ${t.derived.chronology}` : ''})`);
    }
    if (t.confidence && t.confidence !== 'undated') parts.push(`[${t.confidence}]`);
    return parts.join(' ');
}

function nodeSection(node) {
    const lines = [];
    lines.push(`### ${node.label}`);
    lines.push('');
    lines.push(`*${KIND_LABELS[node.kind] || node.kind}*${node.subtype ? ` — ${node.subtype}` : ''}`);
    lines.push('');

    const timeStr = formatTime(node);
    if (timeStr) {
        lines.push(`**Time:** ${timeStr}`);
        lines.push('');
    }

    if (node.time?.derivation?.steps?.length) {
        lines.push('**Derivation:**');
        node.time.derivation.steps.forEach((step, i) => lines.push(`${i + 1}. ${step}`));
        if (node.time.derivation.sources?.length) {
            lines.push('');
            lines.push(`Sources: ${node.time.derivation.sources.join('; ')}`);
        }
        lines.push('');
    }

    if (node.kind === 'covenant' && node.terms) {
        lines.push('**Terms:**');
        if (node.terms.promise) lines.push(`- Promise: ${node.terms.promise}`);
        if (node.terms.condition) lines.push(`- Condition: ${node.terms.condition}`);
        if (node.terms.sign) lines.push(`- Sign: ${node.terms.sign}`);
        if (node.status) lines.push(`- Status: ${node.status}`);
        lines.push('');
    }
    if (node.kind === 'person') {
        if (node.roles?.length) lines.push(`**Roles:** ${node.roles.join(', ')}`);
        if (node.group) lines.push(`**Group:** ${node.group}`);
        lines.push('');
    }
    if (node.kind === 'book') {
        if (node.author?.name) lines.push(`**Author:** ${node.author.name}${node.author.disputed ? ' (disputed)' : ''}`);
        if (node.genre) lines.push(`**Genre:** ${node.genre}`);
        lines.push('');
    }
    if (node.kind === 'political' && node.trajectory) {
        lines.push(`**Trajectory:** ${node.trajectory}`);
        lines.push('');
    }
    if (node.kind === 'place') {
        if (node.modernName) lines.push(`**Modern name:** ${node.modernName}`);
        if (node.coords) lines.push(`**Coords:** ${node.coords[0]}, ${node.coords[1]}`);
        lines.push('');
    }

    if (node.source?.length) {
        lines.push(`**Source:** ${node.source.join('; ')}`);
        lines.push('');
    }

    if (node.note) {
        lines.push(`> ${node.note}`);
        lines.push('');
    }

    return lines.join('\n');
}

function edgesSection(edges, nodes) {
    if (!edges.length) return '';
    const labelMap = new Map(nodes.map((n) => [n.id, n.label]));
    const lines = ['## Relationships', ''];
    for (const e of edges) {
        const from = labelMap.get(e.from) || e.from;
        const to = labelMap.get(e.to) || e.to;
        const conf = e.confidence ? ` *(${e.confidence})*` : '';
        lines.push(`- **${from}** → ${e.kind} → **${to}**${conf}`);
        if (e.claim) lines.push(`  - Claim: ${e.claim}`);
        if (e.source?.length) lines.push(`  - Source: ${e.source.join('; ')}`);
    }
    lines.push('');
    return lines.join('\n');
}

export function docToMarkdown(doc) {
    const lines = [];
    lines.push(`# ${doc.meta?.title || 'Untitled Timeline'}`);
    lines.push('');
    if (doc.meta?.author) {
        lines.push(`*${doc.meta.author}*`);
        lines.push('');
    }
    if (doc.meta?.yearRange) {
        lines.push(`**Range:** ${doc.meta.yearRange[0]} – ${doc.meta.yearRange[1]}`);
        if (doc.meta?.defaultChronology) lines.push(`**Chronology:** ${doc.meta.defaultChronology}`);
        lines.push('');
    }

    const byKind = {};
    for (const node of doc.nodes) {
        (byKind[node.kind] ||= []).push(node);
    }
    const kindOrder = ['period', 'span', 'event', 'person', 'place', 'covenant', 'book', 'political', 'theme'];
    for (const kind of kindOrder) {
        const group = byKind[kind];
        if (!group?.length) continue;
        lines.push(`## ${KIND_LABELS[kind]}s`);
        lines.push('');
        for (const node of group) {
            lines.push(nodeSection(node));
        }
    }

    lines.push(edgesSection(doc.edges, doc.nodes));

    return lines.join('\n');
}
