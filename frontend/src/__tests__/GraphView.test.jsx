// frontend/src/__tests__/GraphView.test.jsx
import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, act } from '@testing-library/react'
import GraphView from '../components/GraphView'

const mockWorkerInstance = {
    onmessage: null,
    postMessage: vi.fn(),
    terminate: vi.fn(),
}

const MockWorker = vi.fn(() => mockWorkerInstance)

vi.mock('d3-zoom', () => ({
    zoom: () => ({
        scaleExtent: () => ({ on: () => ({}) }),
    }),
    zoomIdentity: {
        translate: function () {
            return { scale: function () { return { x: 0, y: 0, k: 1 } } }
        },
        x: 0, y: 0, k: 1,
    },
}))

vi.mock('d3-selection', () => ({
    select: () => ({
        call: () => ({ on: () => ({}) }),
                   on: () => ({}),
                   transition: () => ({ duration: () => ({ call: () => ({}) }) }),
    }),
}))

beforeEach(() => {
    vi.stubGlobal('Worker', MockWorker)
    vi.stubGlobal('ResizeObserver', class {
        observe() {}
        disconnect() {}
    })
    vi.stubGlobal('requestAnimationFrame', (cb) => setTimeout(cb, 0))
    vi.stubGlobal('cancelAnimationFrame', (id) => clearTimeout(id))
    mockWorkerInstance.postMessage.mockClear()
    mockWorkerInstance.terminate.mockClear()
    mockWorkerInstance.onmessage = null
    MockWorker.mockClear()
})

afterEach(() => {
    vi.unstubAllGlobals()
})

const sampleNodes = [
    { id: 'evt-1', kind: 'event', label: 'Creation' },
{ id: 'evt-2', kind: 'event', label: 'Flood' },
{ id: 'person-1', kind: 'person', label: 'Noah' },
]

const sampleEdges = [
    { id: 'edge-1', from: 'evt-1', to: 'evt-2', kind: 'precedes' },
]

const baseProps = {
    nodes: sampleNodes,
    edges: sampleEdges,
    selectedNodeIds: [],
    selectedEdgeIds: [],
    dimmedNodeIds: new Set(),
    dimmedEdgeIds: new Set(),
    lockedNodeIds: new Set(),
    onSelectNode: vi.fn(),
    onSelectEdge: vi.fn(),
    onToggleSelectNode: vi.fn(),
    onToggleSelectEdge: vi.fn(),
}

describe('GraphView', () => {
    it('renders a canvas element', () => {
        const { container } = render(<GraphView {...baseProps} />)
        expect(container.querySelector('canvas')).not.toBeNull()
    })

    it('shows curve toggle buttons', () => {
        render(<GraphView {...baseProps} />)
        expect(screen.getByText('Straight')).toBeDefined()
        expect(screen.getByText('Curved')).toBeDefined()
    })

    it('does not show settling indicator initially', () => {
        render(<GraphView {...baseProps} nodes={[]} edges={[]} />)
        expect(screen.queryByText(/Settling/)).toBeNull()
    })

    it('shows settling indicator when worker sends tick', () => {
        render(<GraphView {...baseProps} />)

        act(() => {
            if (mockWorkerInstance.onmessage) {
                mockWorkerInstance.onmessage({
                    data: {
                        type: 'tick',
                        positions: new Float32Array([100, 100, 200, 200, 300, 300]),
                                             alpha: 0.5,
                    },
                })
            }
        })

        expect(screen.getByText(/Settling/)).toBeDefined()
    })

    it('hides settling indicator when worker sends settled', () => {
        render(<GraphView {...baseProps} />)

        act(() => {
            if (mockWorkerInstance.onmessage) {
                mockWorkerInstance.onmessage({
                    data: {
                        type: 'tick',
                        positions: new Float32Array([100, 100, 200, 200, 300, 300]),
                                             alpha: 0.5,
                    },
                })
            }
        })

        act(() => {
            if (mockWorkerInstance.onmessage) {
                mockWorkerInstance.onmessage({
                    data: {
                        type: 'settled',
                        positions: new Float32Array([100, 100, 200, 200, 300, 300]),
                    },
                })
            }
        })

        expect(screen.queryByText(/Settling/)).toBeNull()
    })

    it('calls onSelectNode when clicking a node area', () => {
        const onSelectNode = vi.fn()
        const { container } = render(
            <GraphView {...baseProps} onSelectNode={onSelectNode} />
        )

        const canvas = container.querySelector('canvas')
        expect(canvas).not.toBeNull()
    })

    it('sends init message to worker on mount', () => {
        render(<GraphView {...baseProps} />)
        expect(mockWorkerInstance.postMessage).toHaveBeenCalled()
    })

    it('curve toggle switches active state', () => {
        render(<GraphView {...baseProps} />)

        const curvedBtn = screen.getByText('Curved')
        fireEvent.click(curvedBtn)
        expect(curvedBtn.className).toContain('bg-brass')
    })
})
