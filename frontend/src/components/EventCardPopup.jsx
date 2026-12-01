import { getCardSections } from '../utils/cardSections.js';

const KIND_LABELS = {
    event: 'Event', span: 'Span', person: 'Person', place: 'Place',
    covenant: 'Covenant', book: 'Book', political: 'Political',
    theme: 'Theme', period: 'Period',
};

const CARD_WIDTH = 288;
const CARD_HEIGHT = 320;
const OFFSET = 12;

export default function EventCardPopup({ node, edges, nodeLabelMap, position, onCardEnter, onCardLeave }) {
    if (!node) return null;

    const sections = getCardSections(node, edges, nodeLabelMap);

    const vw = window.innerWidth;
    const vh = window.innerHeight;

    const left = position.x + OFFSET + CARD_WIDTH > vw
    ? position.x - CARD_WIDTH - OFFSET
    : position.x + OFFSET;

    const top = position.y + CARD_HEIGHT > vh
    ? position.y - CARD_HEIGHT - 8
    : position.y - 8;

    return (
        <div
        className="fixed z-50 bg-panel border border-rule rounded shadow-lg max-w-xs w-72 text-xs"
        style={{ left, top }}
        onMouseEnter={onCardEnter}
        onMouseLeave={onCardLeave}
        >
        <div className="px-3 py-2 border-b border-rule flex items-start gap-2">
        {node.image && (
            <img
            src={node.image}
            alt=""
            className="w-10 h-10 rounded object-cover shrink-0"
            />
        )}
        <div className="min-w-0">
        <div className="font-display text-parchment text-sm leading-tight">{node.label}</div>
        <div className="text-micro text-muted mt-0.5">
        {KIND_LABELS[node.kind] || node.kind}
        {node.subtype ? ` · ${node.subtype}` : ''}
        </div>
        </div>
        </div>

        <div className="px-3 py-2 space-y-2 max-h-80 overflow-y-auto">
        {sections.map((sec) => (
            <div key={sec.title}>
            <div className="text-micro text-brass uppercase tracking-wide mb-1">{sec.title}</div>
            {sec.fields.map((f, i) => (
                <div key={i} className="flex gap-1.5 leading-relaxed">
                <span className="text-muted shrink-0 min-w-[60px]">{f.label}</span>
                <span className="text-parchment/90 break-words">{f.value}</span>
                </div>
            ))}
            </div>
        ))}
        {!sections.length && (
            <div className="text-muted italic">No additional details.</div>
        )}
        </div>
        </div>
    );
}
