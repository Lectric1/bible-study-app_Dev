// Column definitions for the Spreadsheet view.
// Each column: { key, label, width, minWidth, editable, type, accessor, setter }
//   accessor(item) → display string
//   setter(item, rawValue) → { path, value }  (for dispatch)
//   type: 'text' | 'number' | 'boolean' | 'enum' | 'array'
//   enum: optional array of allowed values

// ─── Node columns ────────────────────────────────────────────────────────────

export const NODE_COLUMNS = [
  {
    key: 'id',
    label: 'ID',
    width: 80,
    minWidth: 60,
    editable: false,
    type: 'text',
    accessor: (n) => n.id,
  },
  {
    key: 'label',
    label: 'Label',
    width: 180,
    minWidth: 100,
    editable: true,
    type: 'text',
    accessor: (n) => n.label,
    setter: (n, v) => ({ path: 'label', value: v }),
  },
  {
    key: 'kind',
    label: 'Kind',
    width: 90,
    minWidth: 70,
    editable: true,
    type: 'enum',
    enum: ['event', 'span', 'person', 'place', 'covenant', 'book', 'political', 'theme', 'period'],
    accessor: (n) => n.kind,
    setter: (n, v) => ({ path: 'kind', value: v }),
  },
  {
    key: 'subtype',
    label: 'Subtype',
    width: 100,
    minWidth: 70,
    editable: true,
    type: 'text',
    accessor: (n) => n.subtype || '',
    setter: (n, v) => ({ path: 'subtype', value: v }),
  },
  {
    key: 'time.derived.start',
    label: 'Start',
    width: 80,
    minWidth: 60,
    editable: true,
    type: 'number',
    accessor: (n) => n.time?.derived?.start ?? '',
    setter: (n, v) => ({ path: 'time.derived.start', value: v === '' ? null : Number(v) }),
  },
  {
    key: 'time.derived.end',
    label: 'End',
    width: 80,
    minWidth: 60,
    editable: true,
    type: 'number',
    accessor: (n) => n.time?.derived?.end ?? '',
    setter: (n, v) => ({ path: 'time.derived.end', value: v === '' ? null : Number(v) }),
  },
  {
    key: 'confidence',
    label: 'Confidence',
    width: 100,
    minWidth: 80,
    editable: true,
    type: 'enum',
    enum: ['exact', 'approximate', 'disputed', 'undated'],
    accessor: (n) => n.confidence || '',
    setter: (n, v) => ({ path: 'confidence', value: v }),
  },
  {
    key: 'group',
    label: 'Group',
    width: 90,
    minWidth: 60,
    editable: true,
    type: 'text',
    accessor: (n) => n.group || '',
    setter: (n, v) => ({ path: 'group', value: v }),
  },
  {
    key: 'roles',
    label: 'Roles',
    width: 140,
    minWidth: 80,
    editable: true,
    type: 'array',
    accessor: (n) => (n.roles || []).join(', '),
    setter: (n, v) => ({ path: 'roles', value: v ? v.split(',').map((s) => s.trim()).filter(Boolean) : [] }),
  },
  {
    key: 'tags',
    label: 'Tags',
    width: 140,
    minWidth: 80,
    editable: true,
    type: 'array',
    accessor: (n) => (n.tags || []).join(', '),
    setter: (n, v) => ({ path: 'tags', value: v ? v.split(',').map((s) => s.trim()).filter(Boolean) : [] }),
  },
  {
    key: 'locked',
    label: 'Locked',
    width: 60,
    minWidth: 50,
    editable: true,
    type: 'boolean',
    accessor: (n) => (n.locked ? '🔒' : ''),
    setter: (n, v) => ({ path: 'locked', value: v }),
  },
  {
    key: 'note',
    label: 'Note',
    width: 200,
    minWidth: 100,
    editable: true,
    type: 'text',
    accessor: (n) => n.note || '',
    setter: (n, v) => ({ path: 'note', value: v }),
  },
];

// ─── Edge columns ────────────────────────────────────────────────────────────

export const EDGE_COLUMNS = [
  {
    key: 'id',
    label: 'ID',
    width: 80,
    minWidth: 60,
    editable: false,
    type: 'text',
    accessor: (e) => e.id,
  },
  {
    key: 'from',
    label: 'From',
    width: 100,
    minWidth: 70,
    editable: false,
    type: 'text',
    accessor: (e) => e.from,
  },
  {
    key: 'to',
    label: 'To',
    width: 100,
    minWidth: 70,
    editable: false,
    type: 'text',
    accessor: (e) => e.to,
  },
  {
    key: 'kind',
    label: 'Kind',
    width: 110,
    minWidth: 80,
    editable: true,
    type: 'enum',
    enum: [
      'causes', 'precedes', 'concurrent', 'contains', 'synchronizes',
      'responds', 'prophesies', 'fulfills', 'types', 'escalates', 'contrasts', 'covenants',
      'father_of', 'teacher_of', 'succeeds', 'rival_of', 'allied_with', 'vassal_of', 'located_in', 'governs',
      'part_of', 'echoes', 'references',
    ],
    accessor: (e) => e.kind,
    setter: (e, v) => ({ path: 'kind', value: v }),
  },
  {
    key: 'subtype',
    label: 'Subtype',
    width: 100,
    minWidth: 70,
    editable: true,
    type: 'text',
    accessor: (e) => e.subtype || '',
    setter: (e, v) => ({ path: 'subtype', value: v }),
  },
  {
    key: 'confidence',
    label: 'Confidence',
    width: 100,
    minWidth: 80,
    editable: true,
    type: 'enum',
    enum: ['certain', 'probable', 'traditional', 'speculative'],
    accessor: (e) => e.confidence,
    setter: (e, v) => ({ path: 'confidence', value: v }),
  },
  {
    key: 'claim',
    label: 'Claim',
    width: 160,
    minWidth: 80,
    editable: true,
    type: 'text',
    accessor: (e) => e.claim || '',
    setter: (e, v) => ({ path: 'claim', value: v }),
  },
  {
    key: 'color',
    label: 'Color',
    width: 80,
    minWidth: 60,
    editable: true,
    type: 'text',
    accessor: (e) => e.color || '',
    setter: (e, v) => ({ path: 'color', value: v }),
  },
  {
    key: 'locked',
    label: 'Locked',
    width: 60,
    minWidth: 50,
    editable: true,
    type: 'boolean',
    accessor: (e) => (e.locked ? '🔒' : ''),
    setter: (e, v) => ({ path: 'locked', value: v }),
  },
  {
    key: 'note',
    label: 'Note',
    width: 200,
    minWidth: 100,
    editable: true,
    type: 'text',
    accessor: (e) => e.note || '',
    setter: (e, v) => ({ path: 'note', value: v }),
  },
];

// ─── Sort helper ─────────────────────────────────────────────────────────────

export function sortItems(items, column, dir) {
  if (!dir) return items;
  const accessor = column.accessor;
  const sorted = [...items].sort((a, b) => {
    const va = accessor(a);
    const vb = accessor(b);
    if (va == null && vb == null) return 0;
    if (va == null) return 1;
    if (vb == null) return -1;
    if (typeof va === 'number' && typeof vb === 'number') return va - vb;
    return String(va).localeCompare(String(vb));
  });
  if (dir === 'desc') sorted.reverse();
  return sorted;
}
