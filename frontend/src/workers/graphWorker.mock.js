// frontend/src/workers/graphWorker.mock.js
//
// Synchronous mock of graphWorker for jsdom tests.
// No d3-force dependency — uses a trivial circular layout to
// verify the message protocol (init, tick, settled, pin, unpin, reheat, stop).

export class GraphWorkerMock {
    constructor() {
        this.onmessage = null
        this._nodes = []
        this._edges = []
        this._pinned = new Map()
        this._settled = false
        this._running = false
    }

    postMessage(msg) {
        switch (msg.type) {
            case 'init':
                this._handleInit(msg.nodes, msg.edges)
                break
            case 'reheat':
                this._handleReheat()
                break
            case 'pin':
                this._handlePin(msg.id, msg.x, msg.y)
                break
            case 'unpin':
                this._handleUnpin(msg.id)
                break
            case 'stop':
                this._handleStop()
                break
        }
    }

    terminate() {
        this._handleStop()
    }

    _emit(data) {
        if (this.onmessage) {
            this.onmessage({ data })
        }
    }

    _getPositions() {
        const positions = new Float32Array(this._nodes.length * 2)
        for (let i = 0; i < this._nodes.length; i++) {
            positions[i * 2] = this._nodes[i].x
            positions[i * 2 + 1] = this._nodes[i].y
        }
        return positions
    }

    _layoutCircle() {
        const n = this._nodes.length
        if (n === 0) return
            const radius = Math.max(50, n * 15)
            const cx = 500
            const cy = 400
            for (let i = 0; i < n; i++) {
                const angle = (2 * Math.PI * i) / n
                this._nodes[i].x = cx + radius * Math.cos(angle)
                this._nodes[i].y = cy + radius * Math.sin(angle)
            }
    }

    _simulateTicks(tickCount, startAlpha) {
        for (let t = 0; t < tickCount; t++) {
            const alpha = startAlpha * Math.pow(0.8, t)
            for (const node of this._nodes) {
                if (node.fx != null) continue
                    node.x += (500 - node.x) * 0.05
                    node.y += (400 - node.y) * 0.05
            }
            this._emit({ type: 'tick', positions: this._getPositions(), alpha })
        }
    }

    _handleInit(rawNodes, rawEdges) {
        this._handleStop()

        this._nodes = rawNodes.map(function (n) {
            return { id: n.id, x: n.x || 0, y: n.y || 0, fx: null, fy: null }
        })
        this._edges = rawEdges.map(function (e) {
            return { source: e.from, target: e.to }
        })
        this._pinned = new Map()
        this._settled = false
        this._running = true

        this._layoutCircle()
        this._simulateTicks(5, 1.0)

        this._settled = true
        this._running = false
        this._emit({ type: 'settled', positions: this._getPositions() })
    }

    _handleReheat() {
        if (this._nodes.length === 0) return
            this._settled = false
            this._running = true

            this._simulateTicks(3, 0.3)

            this._settled = true
            this._running = false
            this._emit({ type: 'settled', positions: this._getPositions() })
    }

    _handlePin(id, x, y) {
        this._pinned.set(id, { x: x, y: y })
        const node = this._nodes.find(function (n) { return n.id === id })
        if (node) {
            node.fx = x
            node.fy = y
            node.x = x
            node.y = y
        }
    }

    _handleUnpin(id) {
        this._pinned.delete(id)
        const node = this._nodes.find(function (n) { return n.id === id })
        if (node) {
            node.fx = null
            node.fy = null
        }
    }

    _handleStop() {
        this._nodes = []
        this._edges = []
        this._pinned = new Map()
        this._settled = false
        this._running = false
    }

    get isSettled() {
        return this._settled
    }

    getNodePosition(id) {
        const node = this._nodes.find(function (n) { return n.id === id })
        return node ? { x: node.x, y: node.y } : null
    }
}
