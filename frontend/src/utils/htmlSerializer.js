// Generates a self-contained HTML file with interactive timeline + hover cards.

import { docToTimelineSvg } from './timelineSvgSerializer.js';
import { getCardSections } from './cardSections.js';

const KIND_LABELS = {
    event: 'Event', span: 'Span', person: 'Person', place: 'Place',
    covenant: 'Covenant', book: 'Book', political: 'Political',
    theme: 'Theme', period: 'Period',
};

function esc(str) {
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function safeImageUrl(url) {
    if (!url) return null;
    if (url.startsWith('https://') || url.startsWith('data:image/')) return url;
    return null;
}

function nodeCardHtml(node, connectedEdges, nodeLabelMap) {
    const sections = getCardSections(node, connectedEdges, nodeLabelMap);
    const img = safeImageUrl(node.image);

    let html = `<div class="card" data-node-id="${esc(node.id)}" style="display:none;">`;
    html += `<div class="card-header">`;
    if (img) {
        html += `<img src="${esc(img)}" alt="" class="card-img"/>`;
    }
    html += `<div><div class="card-title">${esc(node.label)}</div>`;
    html += `<div class="card-kind">${KIND_LABELS[node.kind] || node.kind}${node.subtype ? ` &middot; ${esc(node.subtype)}` : ''}</div></div>`;
    html += `</div>`;

    for (const sec of sections) {
        html += `<div class="card-section"><div class="card-section-title">${esc(sec.title)}</div>`;
        for (const f of sec.fields) {
            html += `<div class="card-field"><span class="card-field-label">${esc(f.label)}</span><span class="card-field-value">${esc(f.value)}</span></div>`;
        }
        html += `</div>`;
    }

    if (!sections.length) {
        html += `<div class="card-section"><span class="card-field-value" style="font-style:italic;">No additional details.</span></div>`;
    }

    html += `</div>`;
    return html;
}

export function docToHtml(doc, options = {}) {
    const { blackAndWhite = false, trackFilter = null } = options;
    const title = doc.meta?.title || 'Untitled Timeline';

    const svg = docToTimelineSvg(doc, { width: 1200, height: 600, blackAndWhite, trackFilter });

    const nodeLabelMap = new Map(doc.nodes.map((n) => [n.id, n.label]));
    const cardsHtml = doc.nodes
        .map((n) => {
            const connected = doc.edges.filter((e) => e.from === n.id || e.to === n.id);
            return nodeCardHtml(n, connected, nodeLabelMap);
        })
        .join('\n');

    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1.0"/>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src https: data:;"/>
<title>${esc(title)}</title>
<style>
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#1a1a1a;color:#e5e5e5;padding:24px}
h1{font-size:1.4rem;margin-bottom:4px}
.meta{color:#9ca3af;font-size:0.85rem;margin-bottom:16px}
.timeline-wrap{overflow-x:auto;border:1px solid #333;border-radius:8px;background:#111;margin-bottom:24px}
.timeline-wrap svg{display:block}
.cards-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:12px}
.card{background:#1e1e1e;border:1px solid #333;border-radius:8px;padding:12px;font-size:0.8rem}
.card-header{display:flex;gap:10px;align-items:flex-start;margin-bottom:8px}
.card-img{width:40px;height:40px;border-radius:6px;object-fit:cover;flex-shrink:0}
.card-title{font-weight:600;font-size:0.9rem}
.card-kind{color:#9ca3af;font-size:0.75rem;margin-top:2px}
.card-section{margin-top:8px;padding-top:8px;border-top:1px solid #2a2a2a}
.card-section-title{color:#b45309;font-size:0.7rem;text-transform:uppercase;letter-spacing:0.05em;margin-bottom:4px}
.card-field{display:flex;gap:6px;margin-bottom:2px}
.card-field-label{color:#9ca3af;min-width:70px;flex-shrink:0}
.card-field-value{color:#e5e5e5;word-break:break-word}
/* Hover card (positioned near cursor) */
#hover-card{position:fixed;z-index:100;max-width:300px;max-height:400px;overflow-y:auto;background:#1e1e1e;border:1px solid #555;border-radius:8px;padding:12px;font-size:0.8rem;display:none;box-shadow:0 4px 20px rgba(0,0,0,0.5)}
</style>
</head>
<body>
<h1>${esc(title)}</h1>
<div class="meta">
${doc.meta?.author ? `By ${esc(doc.meta.author)} &middot; ` : ''}
${doc.meta?.yearRange ? `${doc.meta.yearRange[0]} &ndash; ${doc.meta.yearRange[1]}` : ''}
${doc.meta?.defaultChronology ? ` &middot; ${esc(doc.meta.defaultChronology)} chronology` : ''}
</div>

<div class="timeline-wrap">
${svg}
</div>

<h2 style="font-size:1rem;margin-bottom:12px">All Entries</h2>
<div class="cards-grid">
${cardsHtml}
</div>

<!-- Hover card (reuses same structure) -->
<div id="hover-card"></div>

<script>
(function(){
  // Make SVG nodes hoverable: show matching card
  var hoverCard = document.getElementById('hover-card');
  var cards = document.querySelectorAll('.card');
  var cardMap = {};
  cards.forEach(function(c){ cardMap[c.dataset.nodeId] = c; });

  // Add hover targets to SVG elements (circles, lines, rects, paths in node groups)
  var svg = document.querySelector('.timeline-wrap svg');
  if (!svg) return;

  // We add invisible hover circles at node positions
  // Since we can't easily map SVG elements to node IDs in static output,
  // we use the <title> elements as anchors
  var titles = svg.querySelectorAll('title');
  var nodeEls = svg.querySelectorAll('[class*="node"], circle, line, path');

  // Simpler approach: add mousemove on the SVG and find nearest node
  // For v1: cards are always visible in the grid below. Hover is a bonus.
  // We'll make the grid cards highlight on hover of their corresponding SVG element.

  // For now: clicking a card scrolls to it (already visible in grid).
  // The "interactive" part is that cards are searchable/filterable:
  var filterInput = document.createElement('input');
  filterInput.type = 'text';
  filterInput.placeholder = 'Filter entries...';
  filterInput.style.cssText = 'width:100%;padding:8px 12px;margin-bottom:12px;border:1px solid #333;border-radius:6px;background:#111;color:#e5e5e5;font-size:0.85rem;';
  var grid = document.querySelector('.cards-grid');
  grid.parentNode.insertBefore(filterInput, grid);

  filterInput.addEventListener('input', function(){
    var q = this.value.toLowerCase();
    cards.forEach(function(c){
      var text = c.textContent.toLowerCase();
      c.style.display = text.indexOf(q) !== -1 ? '' : 'none';
    });
  });
})();
</script>
</body>
</html>`;
}
