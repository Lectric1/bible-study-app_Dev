// Pure function: extracts display sections from a node + its connected edges.
// Used by EventCardPopup, EventCardPdf, and htmlSerializer.

const KIND_LABELS = {
    event: 'Event', span: 'Span', person: 'Person', place: 'Place',
    covenant: 'Covenant', book: 'Book', political: 'Political',
    theme: 'Theme', period: 'Period',
};

function formatTime(node) {
    const t = node.time;
    if (!t) return null;
    const fields = [];
    if (t.anchor) fields.push({ label: 'Anchor', value: t.anchor });
    if (t.derived?.start != null) {
        const range = t.derived.end != null
            ? `${t.derived.start} – ${t.derived.end}`
            : `${t.derived.start}`;
        fields.push({ label: 'Derived', value: range + (t.derived.chronology ? ` (${t.derived.chronology})` : '') });
    }
    if (t.confidence && t.confidence !== 'undated') fields.push({ label: 'Confidence', value: t.confidence });
    if (t.alternatives?.length) {
        fields.push({ label: 'Alternatives', value: t.alternatives.map(a => `${a.year} (${a.chronology})${a.note ? ` — ${a.note}` : ''}`).join('; ') });
    }
    return fields.length ? fields : null;
}

function kindSpecific(node) {
    const fields = [];
    switch (node.kind) {
        case 'person':
            if (Array.isArray(node.roles) && node.roles.length) fields.push({ label: 'Roles', value: node.roles.join(', ') });
            if (node.group) fields.push({ label: 'Group', value: node.group });
            break;
        case 'covenant':
            if (node.terms?.promise) fields.push({ label: 'Promise', value: node.terms.promise });
            if (node.terms?.condition) fields.push({ label: 'Condition', value: node.terms.condition });
            if (node.terms?.sign) fields.push({ label: 'Sign', value: node.terms.sign });
            if (node.status) fields.push({ label: 'Status', value: node.status });
            break;
        case 'book':
            if (node.author?.name) fields.push({ label: 'Author', value: node.author.name + (node.author.disputed ? ' (disputed)' : '') });
            if (node.genre) fields.push({ label: 'Genre', value: node.genre });
            if (Array.isArray(node.eventsDescribed) && node.eventsDescribed.length) fields.push({ label: 'Events', value: node.eventsDescribed.join(', ') });
            break;
        case 'political':
            if (node.trajectory) fields.push({ label: 'Trajectory', value: node.trajectory });
            if (node.group) fields.push({ label: 'Group', value: node.group });
            break;
        case 'place':
            if (node.modernName) fields.push({ label: 'Modern name', value: node.modernName });
            if (node.coords) fields.push({ label: 'Coords', value: `${node.coords[0]}, ${node.coords[1]}` });
            if (Array.isArray(node.siteCandidates) && node.siteCandidates.length) fields.push({ label: 'Site candidates', value: node.siteCandidates.join(', ') });
            break;
        case 'span':
            if (node.time?.statedLength != null) fields.push({ label: 'Stated length', value: `${node.time.statedLength} ${node.time.statedUnit || ''}` });
            break;
    }
    return fields.length ? fields : null;
}

export function getCardSections(node, connectedEdges = [], nodeLabelMap = new Map()) {
    const sections = [];

    // Time
    const timeFields = formatTime(node);
    if (timeFields) sections.push({ title: 'Time', fields: timeFields });

    // Derivation
    const steps = node.time?.derivation?.steps;
    if (steps?.length) {
        const derivFields = steps.map((s, i) => ({ label: `${i + 1}.`, value: s }));
        if (node.time.derivation.sources?.length) {
            derivFields.push({ label: 'Sources', value: node.time.derivation.sources.join('; ') });
        }
        sections.push({ title: 'Derivation', fields: derivFields });
    }

    // Kind-specific
    const ks = kindSpecific(node);
    if (ks) sections.push({ title: KIND_LABELS[node.kind] || node.kind, fields: ks });

    // Connections
    if (connectedEdges.length) {
        const connFields = connectedEdges.map(e => {
            const otherId = e.from === node.id ? e.to : e.from;
            const otherLabel = nodeLabelMap.get(otherId) || otherId;
            const dir = e.from === node.id ? '→' : '←';
            return { label: `${dir} ${e.kind}`, value: `${otherLabel}${e.confidence ? ` (${e.confidence})` : ''}` };
        });
        sections.push({ title: 'Connections', fields: connFields });
    }

    // Meta
    const metaFields = [];
    if (node.tags?.length) metaFields.push({ label: 'Tags', value: node.tags.join(', ') });
    if (node.source?.length) metaFields.push({ label: 'Source', value: node.source.join('; ') });
    if (node.confidence) metaFields.push({ label: 'Confidence', value: node.confidence });
    if (node.note) metaFields.push({ label: 'Note', value: node.note });
    if (metaFields.length) sections.push({ title: 'Meta', fields: metaFields });

    return sections;
}
