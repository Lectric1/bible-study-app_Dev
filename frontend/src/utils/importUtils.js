
import { migrateDoc } from './schemaMigrations.js';
// ─── Constants ───────────────────────────────────────────────────────────────

export const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50 MB
export const MAX_NODES = 10000;
export const CURRENT_SCHEMA_VERSION = 1;
const PROTO_GUARD_DEPTH = 100;
const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
// ─── Enum constants (from timeline.schema.json) ──────────────────────────────

const NODE_KINDS = ['event', 'span', 'person', 'place', 'covenant', 'book', 'political', 'theme', 'period'];
const EDGE_KINDS = [
    'causes', 'precedes', 'concurrent', 'contains', 'synchronizes',
'responds', 'prophesies', 'fulfills', 'types', 'escalates', 'contrasts', 'covenants',
'father_of', 'teacher_of', 'succeeds', 'rival_of', 'allied_with', 'vassal_of', 'located_in', 'governs',
'part_of', 'echoes', 'references',
];
const TIME_CONFIDENCE = ['exact', 'approximate', 'disputed', 'undated'];
const EDGE_CONFIDENCE = ['certain', 'probable', 'traditional', 'speculative'];
const COVENANT_STATUS = ['active', 'fulfilled', 'superseded', 'awaiting'];
const POLITICAL_TRAJECTORY = ['rising', 'stable', 'declining', 'collapsed'];

// ─── Step 2: protoGuard ──────────────────────────────────────────────────────

export function protoGuard(obj, depth = 0) {
  if (depth > PROTO_GUARD_DEPTH) return { ok: false, error: 'Proto guard: max depth exceeded' };
  if (obj === null || typeof obj !== 'object') return { ok: true };

  if (Array.isArray(obj)) {
    for (let i = 0; i < obj.length; i++) {
      const result = protoGuard(obj[i], depth + 1);
      if (!result.ok) return result;
    }
    return { ok: true };
  }

  for (const key of Object.keys(obj)) {
    if (DANGEROUS_KEYS.has(key)) {
      return { ok: false, error: `Proto-pollution detected: key "${key}"` };
    }
    const result = protoGuard(obj[key], depth + 1);
    if (!result.ok) return result;
  }
  return { ok: true };
}

// ─── Step 3: parseJson ───────────────────────────────────────────────────────

export function parseJson(text) {
  try {
    const value = JSON.parse(text);
    return { ok: true, value };
  } catch (e) {
    return { ok: false, error: `JSON parse error: ${e.message}` };
  }
}

// ─── Step 4: detectFormat ────────────────────────────────────────────────────

export function detectFormat(obj) {
  if (obj === null || typeof obj !== 'object') {
    return { ok: false, error: 'Unrecognized format: not an object' };
  }
  if (obj.meta && Array.isArray(obj.nodes) && Array.isArray(obj.edges)) {
    return { ok: true, format: 'full' };
  }
  if (Array.isArray(obj.nodes) && (obj.edges === undefined || Array.isArray(obj.edges))) {
    return { ok: true, format: 'partial' };
  }
  return { ok: false, error: 'Unrecognized format: expected { meta, nodes, edges } or { nodes, edges? }' };
}

// ─── Step 5: checkSchemaVersion ──────────────────────────────────────────────

export function checkSchemaVersion(doc) {
  if (!doc.meta || doc.meta.schemaVersion === undefined) {
    return { ok: true, needsMigration: false };
  }
  const v = doc.meta.schemaVersion;
  if (v > CURRENT_SCHEMA_VERSION) {
    return { ok: false, error: `Schema version ${v} is newer than supported (${CURRENT_SCHEMA_VERSION})` };
  }
  if (v < CURRENT_SCHEMA_VERSION) {
    return { ok: true, needsMigration: true, fromVersion: v };
  }
  return { ok: true, needsMigration: false };
}


// ─── Step 6: validateNodes ───────────────────────────────────────────────────

export function validateNodes(nodes) {
  const errors = [];
  for (const node of nodes) {
    const prefix = node.id ? `Node "${node.id}"` : 'Node (no id)';

    if (typeof node.id !== 'string' || node.id.length === 0) {
      errors.push({ nodeId: node.id, field: 'id', message: `${prefix}: "id" must be a non-empty string` });
    }
    if (typeof node.kind !== 'string' || !NODE_KINDS.includes(node.kind)) {
      errors.push({ nodeId: node.id, field: 'kind', message: `${prefix}: "kind" must be one of [${NODE_KINDS.join(', ')}]` });
    }
    if (typeof node.label !== 'string' || node.label.length === 0) {
      errors.push({ nodeId: node.id, field: 'label', message: `${prefix}: "label" must be a non-empty string` });
    }

    if (node.time != null) {
      if (typeof node.time.confidence !== 'string' || !TIME_CONFIDENCE.includes(node.time.confidence)) {
        errors.push({ nodeId: node.id, field: 'time.confidence', message: `${prefix}: "time.confidence" must be one of [${TIME_CONFIDENCE.join(', ')}]` });
      }
    }

    if (node.kind === 'covenant' && node.status != null) {
      if (typeof node.status !== 'string' || !COVENANT_STATUS.includes(node.status)) {
        errors.push({ nodeId: node.id, field: 'status', message: `${prefix}: covenant "status" must be one of [${COVENANT_STATUS.join(', ')}]` });
      }
    }

    if (node.kind === 'political' && node.trajectory != null) {
      if (typeof node.trajectory !== 'string' || !POLITICAL_TRAJECTORY.includes(node.trajectory)) {
        errors.push({ nodeId: node.id, field: 'trajectory', message: `${prefix}: political "trajectory" must be one of [${POLITICAL_TRAJECTORY.join(', ')}]` });
      }
    }
  }
  return errors;
}

// ─── Step 7: validateEdges ───────────────────────────────────────────────────

export function validateEdges(edges, knownNodeIds) {
  const errors = [];
  const warnings = [];
  const nodeIdSet = new Set(knownNodeIds);

  for (const edge of edges) {
    const prefix = edge.id ? `Edge "${edge.id}"` : 'Edge (no id)';

    if (typeof edge.id !== 'string' || edge.id.length === 0) {
      errors.push({ edgeId: edge.id, field: 'id', message: `${prefix}: "id" must be a non-empty string` });
    }
    if (typeof edge.from !== 'string' || edge.from.length === 0) {
      errors.push({ edgeId: edge.id, field: 'from', message: `${prefix}: "from" must be a non-empty string` });
    }
    if (typeof edge.to !== 'string' || edge.to.length === 0) {
      errors.push({ edgeId: edge.id, field: 'to', message: `${prefix}: "to" must be a non-empty string` });
    }
    if (typeof edge.kind !== 'string' || !EDGE_KINDS.includes(edge.kind)) {
      errors.push({ edgeId: edge.id, field: 'kind', message: `${prefix}: "kind" must be one of [${EDGE_KINDS.join(', ')}]` });
    }
    if (edge.confidence != null && !EDGE_CONFIDENCE.includes(edge.confidence)) {
      errors.push({ edgeId: edge.id, field: 'confidence', message: `Invalid edge confidence: '${edge.confidence}'` });
    }

    if (typeof edge.from === 'string' && edge.from.length > 0 && !nodeIdSet.has(edge.from)) {
      warnings.push({ edgeId: edge.id, field: 'from', message: `${prefix}: "from" references unknown node "${edge.from}"` });
    }
    if (typeof edge.to === 'string' && edge.to.length > 0 && !nodeIdSet.has(edge.to)) {
      warnings.push({ edgeId: edge.id, field: 'to', message: `${prefix}: "to" references unknown node "${edge.to}"` });
    }
  }
  return { errors, warnings };
}

// ─── Step 8: checkIdUniqueness ───────────────────────────────────────────────

export function checkIdUniqueness(nodes, edges) {
  const errors = [];
  const nodeIds = new Set();
  for (const n of nodes) {
    if (nodeIds.has(n.id)) {
      errors.push({ nodeId: n.id, field: 'id', message: `Duplicate node ID: "${n.id}"` });
    }
    nodeIds.add(n.id);
  }
  const edgeIds = new Set();
  for (const e of edges) {
    if (edgeIds.has(e.id)) {
      errors.push({ edgeId: e.id, field: 'id', message: `Duplicate edge ID: "${e.id}"` });
    }
    edgeIds.add(e.id);
  }
  return errors;
}

// ─── Step 9: checkNodeCount ──────────────────────────────────────────────────

export function checkNodeCount(nodes) {
  if (nodes.length > MAX_NODES) {
    return [{ nodeId: null, field: 'nodes', message: `Node count ${nodes.length} exceeds maximum of ${MAX_NODES}` }];
  }
  return [];
}

// ─── Step 10: importTimeline (full) ──────────────────────────────────────────

export function importTimeline(text, fileSize) {
  if (fileSize > MAX_FILE_SIZE) {
    return { ok: false, format: 'full', errors: [{ message: `File size ${(fileSize / 1024 / 1024).toFixed(1)} MB exceeds ${MAX_FILE_SIZE / 1024 / 1024} MB limit` }], warnings: [] };
  }

  const parsed = parseJson(text);
  if (!parsed.ok) {
    return { ok: false, format: 'full', errors: [{ message: parsed.error }], warnings: [] };
  }

  const guarded = protoGuard(parsed.value);
  if (!guarded.ok) {
    return { ok: false, format: 'full', errors: [{ message: guarded.error }], warnings: [] };
  }

  const detected = detectFormat(parsed.value);
  if (!detected.ok) {
    return { ok: false, format: 'full', errors: [{ message: detected.error }], warnings: [] };
  }
  if (detected.format !== 'full') {
    return { ok: false, format: 'full', errors: [{ message: 'Expected full timeline format (meta + nodes + edges), got partial' }], warnings: [] };
  }


  const versionCheck = checkSchemaVersion(parsed.value);
  if (!versionCheck.ok) {
    return { ok: false, format: 'full', errors: [{ message: versionCheck.error }], warnings: [] };
  }

  if (versionCheck.needsMigration) {
      const migrated = migrateDoc(parsed.value);
      if (!migrated.ok) {
          return { ok: false, format: 'full', errors: [{ message: migrated.error }], warnings: [] };
      }
      parsed.value = migrated.doc;
  }

  const { nodes, edges } = parsed.value;
  const errors = [];
  const warnings = [];

  const nodeErrors = validateNodes(nodes);
  errors.push(...nodeErrors);

  const nodeIdSet = new Set(nodes.map((n) => n.id));
  const edgeResult = validateEdges(edges, nodeIdSet);
  errors.push(...edgeResult.errors);
  warnings.push(...edgeResult.warnings);

  const uniquenessErrors = checkIdUniqueness(nodes, edges);
  errors.push(...uniquenessErrors);

  const countErrors = checkNodeCount(nodes);
  errors.push(...countErrors);

  return {
    ok: errors.length === 0,
    format: 'full',
    doc: errors.length === 0 ? parsed.value : null,
    needsMigration: versionCheck.needsMigration || false,
    errors,
    warnings,
  };
}

// ─── Step 11: importPartial ──────────────────────────────────────────────────

export function importPartial(text, fileSize, existingNodeIds = []) {
  if (fileSize > MAX_FILE_SIZE) {
    return { ok: false, format: 'partial', errors: [{ message: `File size ${(fileSize / 1024 / 1024).toFixed(1)} MB exceeds ${MAX_FILE_SIZE / 1024 / 1024} MB limit` }], warnings: [] };
  }

  const parsed = parseJson(text);
  if (!parsed.ok) {
    return { ok: false, format: 'partial', errors: [{ message: parsed.error }], warnings: [] };
  }

  const guarded = protoGuard(parsed.value);
  if (!guarded.ok) {
    return { ok: false, format: 'partial', errors: [{ message: guarded.error }], warnings: [] };
  }

  const detected = detectFormat(parsed.value);
  if (!detected.ok) {
    return { ok: false, format: 'partial', errors: [{ message: detected.error }], warnings: [] };
  }
  if (detected.format !== 'partial') {
    return { ok: false, format: 'partial', errors: [{ message: 'Expected partial format (nodes + edges?), got full timeline' }], warnings: [] };
  }

  const { nodes, edges = [] } = parsed.value;
  const errors = [];
  const warnings = [];

  const nodeErrors = validateNodes(nodes);
  errors.push(...nodeErrors);

  const combinedIds = new Set([...existingNodeIds, ...nodes.map((n) => n.id)]);
  const edgeResult = validateEdges(edges, combinedIds);
  errors.push(...edgeResult.errors);
  warnings.push(...edgeResult.warnings);

  const uniquenessErrors = checkIdUniqueness(nodes, edges);
  errors.push(...uniquenessErrors);

  const countErrors = checkNodeCount(nodes);
  errors.push(...countErrors);

  return {
    ok: errors.length === 0,
    format: 'partial',
    doc: errors.length === 0 ? { ...parsed.value, edges } : null,
    needsMigration: false,
    errors,
    warnings,
  };
}
