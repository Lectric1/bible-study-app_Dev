// frontend/src/__tests__/workers/graphWorker.mock.test.js
import { describe, it, expect, beforeEach } from 'vitest'
import { GraphWorkerMock } from '../../workers/graphWorker.mock'


const sampleNodes = [
  { id: 'evt-1' },
  { id: 'evt-2' },
  { id: 'person-1' },
]

const sampleEdges = [
  { from: 'evt-1', to: 'evt-2', kind: 'precedes' },
  { from: 'person-1', to: 'evt-1', kind: 'father_of' },
]

describe('GraphWorkerMock', () => {
  let worker
  let messages

  beforeEach(() => {
    worker = new GraphWorkerMock()
    messages = []
    worker.onmessage = (e) => messages.push(e.data)
  })

  it('emits ticks then settled on init', () => {
    worker.postMessage({ type: 'init', nodes: sampleNodes, edges: sampleEdges })

    const ticks = messages.filter((m) => m.type === 'tick')
    const settled = messages.filter((m) => m.type === 'settled')

    expect(ticks.length).toBeGreaterThan(0)
    expect(settled).toHaveLength(1)
    expect(settled[0].positions).toBeInstanceOf(Float32Array)
    expect(settled[0].positions.length).toBe(sampleNodes.length * 2)
  })

  it('settled positions have finite coordinates', () => {
    worker.postMessage({ type: 'init', nodes: sampleNodes, edges: sampleEdges })

    const settled = messages.find((m) => m.type === 'settled')
    for (let i = 0; i < settled.positions.length; i++) {
      expect(Number.isFinite(settled.positions[i])).toBe(true)
    }
  })

  it('nodes are separated after settle (force layout works)', () => {
    worker.postMessage({ type: 'init', nodes: sampleNodes, edges: sampleEdges })

    const pos1 = worker.getNodePosition('evt-1')
    const pos2 = worker.getNodePosition('evt-2')
    const dist = Math.hypot(pos1.x - pos2.x, pos1.y - pos2.y)
    expect(dist).toBeGreaterThan(10)
  })

  it('pin fixes node position', () => {
    worker.postMessage({ type: 'init', nodes: sampleNodes, edges: sampleEdges })
    worker.postMessage({ type: 'pin', id: 'evt-1', x: 100, y: 200 })

    const pos = worker.getNodePosition('evt-1')
    expect(pos.x).toBe(100)
    expect(pos.y).toBe(200)
  })

  it('unpin releases node position', () => {
    worker.postMessage({ type: 'init', nodes: sampleNodes, edges: sampleEdges })
    worker.postMessage({ type: 'pin', id: 'evt-1', x: 100, y: 200 })
    worker.postMessage({ type: 'unpin', id: 'evt-1' })

    const pos = worker.getNodePosition('evt-1')
    // After unpin, fx/fy are null; position stays where it was
    expect(pos).not.toBeNull()
  })

  it('reheat produces new ticks and settles again', () => {
    worker.postMessage({ type: 'init', nodes: sampleNodes, edges: sampleEdges })
    const countAfterInit = messages.length
    messages.length = 0

    worker.postMessage({ type: 'reheat' })

    const ticks = messages.filter((m) => m.type === 'tick')
    const settled = messages.filter((m) => m.type === 'settled')
    expect(ticks.length).toBeGreaterThan(0)
    expect(settled).toHaveLength(1)
  })

  it('stop clears state', () => {
    worker.postMessage({ type: 'init', nodes: sampleNodes, edges: sampleEdges })
    worker.postMessage({ type: 'stop' })

    expect(worker.isSettled).toBe(false)
    expect(worker.getNodePosition('evt-1')).toBeNull()
  })

  it('init with empty nodes settles immediately', () => {
    worker.postMessage({ type: 'init', nodes: [], edges: [] })

    const settled = messages.find((m) => m.type === 'settled')
    expect(settled).toBeDefined()
    expect(settled.positions.length).toBe(0)
  })

  it('handles single node with no edges', () => {
    worker.postMessage({ type: 'init', nodes: [{ id: 'solo' }], edges: [] })

    const settled = messages.find((m) => m.type === 'settled')
    expect(settled).toBeDefined()
    const pos = worker.getNodePosition('solo')
    expect(Number.isFinite(pos.x)).toBe(true)
    expect(Number.isFinite(pos.y)).toBe(true)
  })
})
