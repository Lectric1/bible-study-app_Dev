// frontend/src/utils/conflictUtils.js

const META_FIELDS = ['title', 'author', 'defaultChronology', 'yearRange'];

export function computeConflicts(currentDoc, incomingDoc) {
  const conflicts = [];

  // ── Meta ──────────────────────────────────────────────────────────────────
  if (incomingDoc.meta && currentDoc.meta) {
    const metaFields = META_FIELDS
      .filter((f) => JSON.stringify(currentDoc.meta[f]) !== JSON.stringify(incomingDoc.meta[f]))
      .map((f) => ({
        key: f,
        currentValue: currentDoc.meta[f],
        incomingValue: incomingDoc.meta[f],
        useIncoming: false,
      }));
    if (metaFields.length) {
      conflicts.push({ type: 'meta', id: 'meta', fields: metaFields, hardConflict: false });
    }
  }

  // ── Nodes ─────────────────────────────────────────────────────────────────
  const currentNodes = new Map(currentDoc.nodes.map((n) => [n.id, n]));
  for (const incoming of incomingDoc.nodes) {
    const existing = currentNodes.get(incoming.id);
    if (!existing) continue; // new node, no conflict

    if (existing.kind !== incoming.kind) {
      conflicts.push({
        type: 'node',
        id: incoming.id,
        current: existing,
        incoming,
        hardConflict: true,
        fields: [],
      });
      continue;
    }

    const fields = getDifferingFields(existing, incoming);
    if (fields.length) {
      conflicts.push({ type: 'node', id: incoming.id, current: existing, incoming, hardConflict: false, fields });
    }
  }

  // ── Edges ─────────────────────────────────────────────────────────────────
  const currentEdges = new Map(currentDoc.edges.map((e) => [e.id, e]));
  for (const incoming of incomingDoc.edges) {
    const existing = currentEdges.get(incoming.id);
    if (!existing) continue;

    if (existing.kind !== incoming.kind) {
      conflicts.push({
        type: 'edge',
        id: incoming.id,
        current: existing,
        incoming,
        hardConflict: true,
        fields: [],
      });
      continue;
    }

    const fields = getDifferingFields(existing, incoming);
    if (fields.length) {
      conflicts.push({ type: 'edge', id: incoming.id, current: existing, incoming, hardConflict: false, fields });
    }
  }

  return conflicts;
}

function getDifferingFields(a, b) {
  const allKeys = new Set([...Object.keys(a), ...Object.keys(b)]);
  const fields = [];
  for (const key of allKeys) {
    const av = a[key];
    const bv = b[key];
    if (JSON.stringify(av) !== JSON.stringify(bv)) {
      fields.push({ key, currentValue: av, incomingValue: bv, useIncoming: false });
    }
  }
  return fields;
}

// Apply user's resolutions to produce the final merged doc
export function applyResolutions(currentDoc, incomingDoc, resolutions) {
  const doc = structuredClone(currentDoc);
  const nodeMap = new Map(doc.nodes.map((n) => [n.id, n]));
  const edgeMap = new Map(doc.edges.map((e) => [e.id, e]));

  // Meta
  const metaRes = resolutions.find((r) => r.type === 'meta');
  if (metaRes) {
    for (const field of metaRes.fields) {
      if (field.useIncoming) {
        doc.meta[field.key] = structuredClone(field.incomingValue);
      }
    }
  }

  // Nodes
  for (const res of resolutions.filter((r) => r.type === 'node')) {
      if (res.hardConflict) {
          if (res.choice === 'incoming') {
              const idx = doc.nodes.findIndex((n) => n.id === res.id);
              if (idx !== -1) doc.nodes[idx] = structuredClone(res.incoming);
          }
      } else {
          const node = doc.nodes.find((n) => n.id === res.id);
          if (node) {
              for (const field of res.fields) {
                  if (field.useIncoming) {
                      node[field.key] = structuredClone(field.incomingValue);
                  }
              }
          }
      }
  }

  // Edges
  for (const res of resolutions.filter((r) => r.type === 'edge')) {
      if (res.hardConflict) {
          if (res.choice === 'incoming') {
              const idx = doc.edges.findIndex((e) => e.id === res.id);
              if (idx !== -1) doc.edges[idx] = structuredClone(res.incoming);
          }
      } else {
          const edge = doc.edges.find((e) => e.id === res.id);
          if (edge) {
              for (const field of res.fields) {
                  if (field.useIncoming) {
                      edge[field.key] = structuredClone(field.incomingValue);
                  }
              }
          }
      }
  }
  // Insert new nodes (not in current)
  const currentIds = new Set(currentDoc.nodes.map((n) => n.id));
  for (const n of incomingDoc.nodes) {
    if (!currentIds.has(n.id)) {
      doc.nodes.push(structuredClone(n));
    }
  }

  // Insert new edges (not in current)
  const currentEdgeIds = new Set(currentDoc.edges.map((e) => e.id));
  for (const e of incomingDoc.edges) {
    if (!currentEdgeIds.has(e.id)) {
      doc.edges.push(structuredClone(e));
    }
  }

  return doc;
}
