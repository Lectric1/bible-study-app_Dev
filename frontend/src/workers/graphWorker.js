// frontend/src/workers/graphWorker.js
import {
  forceSimulation,
  forceManyBody,
  forceLink,
  forceCollide,
  forceCenter,
} from 'd3-force'

let simulation = null
let nodes = []
let edges = []
let pinned = new Map() // id → { x, y }
let settled = false

const THETA = 0.9
const CHARGE = -300
const LINK_DISTANCE = 80
const COLLISION_RADIUS = 18
const ALPHA_MIN = 0.05
const ALPHA_DECAY = 0.0228

self.onmessage = (e) => {
  const msg = e.data

  switch (msg.type) {
    case 'init':
      handleInit(msg.nodes, msg.edges)
      break
    case 'reheat':
      handleReheat()
      break
    case 'pin':
      handlePin(msg.id, msg.x, msg.y)
      break
    case 'unpin':
      handleUnpin(msg.id)
      break
    case 'stop':
      handleStop()
      break
  }
}

function handleInit(rawNodes, rawEdges) {
  handleStop()

  nodes = rawNodes.map((n) => ({
    id: n.id,
    x: n.x || 0,
    y: n.y || 0,
    fx: null,
    fy: null,
  }))
  edges = rawEdges.map((e) => ({ source: e.from, target: e.to }))
  pinned = new Map()
  settled = false

  const width = 1000
  const height = 800

  simulation = forceSimulation(nodes)
    .force('charge', forceManyBody().theta(THETA).strength(CHARGE))
    .force('link', forceLink(edges).distance(LINK_DISTANCE))
    .force('collide', forceCollide(COLLISION_RADIUS))
    .force('center', forceCenter(width / 2, height / 2))
    .alpha(1)
    .alphaMin(ALPHA_MIN)
    .alphaDecay(ALPHA_DECAY)
    .on('tick', onTick)
    .on('end', onEnd)
}

function onTick() {
  const positions = new Float32Array(nodes.length * 2)
  for (let i = 0; i < nodes.length; i++) {
    positions[i * 2] = nodes[i].x
    positions[i * 2 + 1] = nodes[i].y
  }
  self.postMessage({ type: 'tick', positions, alpha: simulation.alpha() })
}

function onEnd() {
  settled = true
  const positions = new Float32Array(nodes.length * 2)
  for (let i = 0; i < nodes.length; i++) {
    positions[i * 2] = nodes[i].x
    positions[i * 2 + 1] = nodes[i].y
  }
  self.postMessage({ type: 'settled', positions })
}

function handleReheat() {
  if (!simulation) return
  settled = false
  simulation.alpha(0.3).restart()
}

function handlePin(id, x, y) {
  pinned.set(id, { x, y })
  const node = nodes.find((n) => n.id === id)
  if (node) {
    node.fx = x
    node.fy = y
  }
  if (simulation && settled) {
    settled = false
    simulation.alpha(0.1).restart()
  }
}

function handleUnpin(id) {
  pinned.delete(id)
  const node = nodes.find((n) => n.id === id)
  if (node) {
    node.fx = null
    node.fy = null
  }
  if (simulation && settled) {
    settled = false
    simulation.alpha(0.1).restart()
  }
}

function handleStop() {
  if (simulation) {
    simulation.stop()
    simulation.on('tick', null)
    simulation.on('end', null)
    simulation = null
  }
  nodes = []
  edges = []
  pinned = new Map()
  settled = false
}
