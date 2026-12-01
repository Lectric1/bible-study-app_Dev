// frontend/src/utils/graphConstants.js

export const NODE_RADIUS = {
  event: 8,
  span: 12,
  person: 10,
  place: 9,
  covenant: 11,
  book: 9,
  political: 10,
  theme: 7,
  period: 14,
}

export const NODE_SHAPE = {
  event: 'circle',
  span: 'roundedRect',
  person: 'circleDot',
  place: 'diamond',
  covenant: 'hexagon',
  book: 'roundedRectTall',
  political: 'triangle',
  theme: 'circleDashed',
  period: 'roundedRectWide',
}

export const NODE_FILL = {
  event: '#2563eb',
  span: '#3b82f6',
  person: '#7c3aed',
  place: '#059669',
  covenant: '#d97706',
  book: '#6b7280',
  political: '#dc2626',
  theme: '#6b7280',
  period: '#4b5563',
}

export const EDGE_COLORS = {
  temporal: '#2563eb',
  narrative: '#7c3aed',
  relational: '#059669',
  structural: '#6b7280',
}

export const EDGE_KIND_TO_CATEGORY = {
  causes: 'temporal',
  precedes: 'temporal',
  concurrent: 'temporal',
  contains: 'temporal',
  synchronizes: 'temporal',
  responds: 'narrative',
  prophesies: 'narrative',
  fulfills: 'narrative',
  types: 'narrative',
  escalates: 'narrative',
  contrasts: 'narrative',
  covenants: 'narrative',
  father_of: 'relational',
  teacher_of: 'relational',
  succeeds: 'relational',
  rival_of: 'relational',
  allied_with: 'relational',
  vassal_of: 'relational',
  located_in: 'relational',
  governs: 'relational',
  part_of: 'structural',
  echoes: 'structural',
  references: 'structural',
}

export const FORCE_PARAMS = {
  theta: 0.9,
  charge: -300,
  linkDistance: 80,
  collisionRadius: 18,
  alphaMin: 0.05,
  alphaDecay: 0.0228,
}

export const CANVAS_PADDING = 40

export const CURVE_OFFSET_FACTOR = 0.2

export const SELECTION_RING_COLOR = '#b45309'
export const SELECTION_RING_WIDTH = 2

export const LOCK_GLYPH = '\u{1F512}'
export const LOCK_GLYPH_SIZE = 10

export const LABEL_FONT = '11px system-ui, sans-serif'
export const LABEL_COLOR = '#1f2937'

export const DIM_OPACITY_NODE = 0.15
export const DIM_OPACITY_EDGE = 0.1

export const ARROW_SIZE = 6
export const ARROW_ANGLE = Math.PI / 6
