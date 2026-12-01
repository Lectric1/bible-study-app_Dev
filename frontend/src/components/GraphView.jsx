// frontend/src/components/GraphView.jsx
import { useEffect, useRef, useState, useCallback } from 'react'
import { zoom, zoomIdentity } from 'd3-zoom'
import { select } from 'd3-selection'
import {
    NODE_RADIUS,
    NODE_SHAPE,
    NODE_FILL,
    EDGE_COLORS,
    EDGE_KIND_TO_CATEGORY,
    CANVAS_PADDING,
    CURVE_OFFSET_FACTOR,
    SELECTION_RING_COLOR,
    SELECTION_RING_WIDTH,
    LOCK_GLYPH,
    LOCK_GLYPH_SIZE,
    LABEL_FONT,
    LABEL_COLOR,
    DIM_OPACITY_NODE,
    DIM_OPACITY_EDGE,
    ARROW_SIZE,
    ARROW_ANGLE,
} from '../utils/graphConstants'
import { SpatialHash } from '../utils/spatialHash'

const DISPOSE_DELAY = 5000

export default function GraphView({
    nodes,
    edges,
    selectedNodeIds,
    selectedEdgeIds,
    dimmedNodeIds,
    dimmedEdgeIds,
    lockedNodeIds,
    onSelectNode,
    onSelectEdge,
    onToggleSelectNode,
    onToggleSelectEdge,
}) {
    const canvasRef = useRef(null)
    const containerRef = useRef(null)
    const workerRef = useRef(null)
    const positionsRef = useRef(new Float32Array(0))
    const nodeIndexRef = useRef(new Map())
    const spatialHashRef = useRef(null)
    const transformRef = useRef(zoomIdentity)
    const zoomBehaviorRef = useRef(null)
    const rafRef = useRef(null)
    const disposedRef = useRef(false)
    const disposeTimerRef = useRef(null)
    const [settling, setSettling] = useState(false)
    const [curveMode, setCurveMode] = useState('straight')
    const curveModeRef = useRef('straight')
    const pinnedRef = useRef(new Set())

    const nodesRef = useRef(nodes)
    const edgesRef = useRef(edges)
    const selectedNodeIdsRef = useRef(selectedNodeIds)
    const selectedEdgeIdsRef = useRef(selectedEdgeIds)
    const dimmedNodeIdsRef = useRef(dimmedNodeIds)
    const dimmedEdgeIdsRef = useRef(dimmedEdgeIds)
    const lockedNodeIdsRef = useRef(lockedNodeIds)

    useEffect(() => { nodesRef.current = nodes }, [nodes])
    useEffect(() => { edgesRef.current = edges }, [edges])
    useEffect(() => { selectedNodeIdsRef.current = selectedNodeIds }, [selectedNodeIds])
    useEffect(() => { selectedEdgeIdsRef.current = selectedEdgeIds }, [selectedEdgeIds])
    useEffect(() => { dimmedNodeIdsRef.current = dimmedNodeIds }, [dimmedNodeIds])
    useEffect(() => { dimmedEdgeIdsRef.current = dimmedEdgeIds }, [dimmedEdgeIds])
    useEffect(() => { lockedNodeIdsRef.current = lockedNodeIds }, [lockedNodeIds])
    useEffect(() => { curveModeRef.current = curveMode }, [curveMode])

    // --- Worker lifecycle ---
    useEffect(() => {
        disposedRef.current = false

        const worker = new Worker(new URL('../workers/graphWorker.js', import.meta.url), { type: 'module' })

        worker.onmessage = (e) => {
            const msg = e.data
            if (msg.type === 'tick') {
                positionsRef.current = msg.positions
                setSettling(true)
            } else if (msg.type === 'settled') {
                positionsRef.current = msg.positions
                setSettling(false)
                rebuildSpatialHash()
            }
        }

        workerRef.current = worker
        startRenderLoop()

        return () => {
            disposedRef.current = true
            stopRenderLoop()
            disposeTimerRef.current = setTimeout(() => {
                worker.terminate()
                workerRef.current = null
            }, DISPOSE_DELAY)
        }
    }, [])

    // --- Init/reheat on structural change ---
    useEffect(() => {
        if (!workerRef.current || nodes.length === 0) return

            const nodeIndex = new Map()
            nodes.forEach((n, i) => nodeIndex.set(n.id, i))
            nodeIndexRef.current = nodeIndex

            workerRef.current.postMessage({
                type: 'init',
                nodes: nodes.map((n) => ({ id: n.id })),
                                          edges: edges.map((e) => ({ from: e.from, to: e.to })),
            })
            setSettling(true)
    }, [nodes.length, edges.length])

    // --- Spatial hash rebuild ---
    const rebuildSpatialHash = useCallback(() => {
        const pos = positionsRef.current
        const ns = nodesRef.current
        const items = []
        for (let i = 0; i < ns.length; i++) {
            const r = NODE_RADIUS[ns[i].kind] || 10
            items.push({ id: ns[i].id, x: pos[i * 2], y: pos[i * 2 + 1], r })
        }
        const cellSize = 40
        const hash = new SpatialHash(cellSize)
        hash.rebuild(items)
        spatialHashRef.current = hash
    }, [])

    // --- Render loop ---
    const startRenderLoop = useCallback(() => {
        const loop = () => {
            if (disposedRef.current) return
                render()
                rafRef.current = requestAnimationFrame(loop)
        }
        rafRef.current = requestAnimationFrame(loop)
    }, [])

    const stopRenderLoop = useCallback(() => {
        if (rafRef.current) {
            cancelAnimationFrame(rafRef.current)
            rafRef.current = null
        }
    }, [])

    // --- Canvas sizing ---
    const resizeCanvas = useCallback(() => {
        const canvas = canvasRef.current
        const container = containerRef.current
        if (!canvas || !container) return
            const dpr = window.devicePixelRatio || 1
            const w = container.clientWidth
            const h = container.clientHeight
            canvas.width = w * dpr
            canvas.height = h * dpr
            canvas.style.width = w + 'px'
            canvas.style.height = h + 'px'
    }, [])

    useEffect(() => {
        resizeCanvas()
        const observer = new ResizeObserver(resizeCanvas)
        if (containerRef.current) observer.observe(containerRef.current)
            return () => observer.disconnect()
    }, [resizeCanvas])

    // --- d3-zoom ---
    useEffect(() => {
        const canvas = canvasRef.current
        if (!canvas) return

            const zoomBehavior = zoom()
            .scaleExtent([0.1, 5])
            .on('zoom', (event) => {
                transformRef.current = event.transform
            })

            zoomBehaviorRef.current = zoomBehavior
            select(canvas).call(zoomBehavior)

            return () => {
                select(canvas).on('.zoom', null)
                zoomBehaviorRef.current = null
            }
    }, [])

    // --- Hit testing ---
    const screenToWorld = useCallback((sx, sy) => {
        const t = transformRef.current
        return {
            x: (sx - t.x) / t.k,
                                      y: (sy - t.y) / t.k,
        }
    }, [])

    const hitTestNode = useCallback((worldX, worldY) => {
        const hash = spatialHashRef.current
        if (!hash) return null
            const candidates = hash.query(worldX, worldY)
            let best = null
            let bestDist = Infinity
            for (const item of candidates) {
                const dx = item.x - worldX
                const dy = item.y - worldY
                const dist = Math.sqrt(dx * dx + dy * dy)
                if (dist <= item.r && dist < bestDist) {
                    best = item
                    bestDist = dist
                }
            }
            return best ? best.id : null
    }, [])

    const hitTestEdge = useCallback((worldX, worldY) => {
        const pos = positionsRef.current
        const es = edgesRef.current
        const nodeIdx = nodeIndexRef.current
        const threshold = 6

        for (const edge of es) {
            const fromIdx = nodeIdx.get(edge.from)
            const toIdx = nodeIdx.get(edge.to)
            if (fromIdx == null || toIdx == null) continue
                const x1 = pos[fromIdx * 2]
                const y1 = pos[fromIdx * 2 + 1]
                const x2 = pos[toIdx * 2]
                const y2 = pos[toIdx * 2 + 1]
                const dist = pointToSegmentDist(worldX, worldY, x1, y1, x2, y2)
                if (dist <= threshold) return edge.id
        }
        return null
    }, [])

    // --- Event handlers ---
    const handleClick = useCallback((e) => {
        const canvas = canvasRef.current
        if (!canvas) return
            const rect = canvas.getBoundingClientRect()
            const sx = e.clientX - rect.left
            const sy = e.clientY - rect.top
            const world = screenToWorld(sx, sy)

            const nodeId = hitTestNode(world.x, world.y)
            if (nodeId) {
                if (e.ctrlKey || e.metaKey) {
                    onToggleSelectNode(nodeId)
                } else {
                    onSelectNode(nodeId)
                }
                return
            }

            const edgeId = hitTestEdge(world.x, world.y)
            if (edgeId) {
                if (e.ctrlKey || e.metaKey) {
                    onToggleSelectEdge(edgeId)
                } else {
                    onSelectEdge(edgeId)
                }
                return
            }

            onSelectNode(null)
    }, [screenToWorld, hitTestNode, hitTestEdge, onSelectNode, onSelectEdge, onToggleSelectNode, onToggleSelectEdge])

    const handleDoubleClick = useCallback((e) => {
        const canvas = canvasRef.current
        if (!canvas) return
            const rect = canvas.getBoundingClientRect()
            const sx = e.clientX - rect.left
            const sy = e.clientY - rect.top
            const world = screenToWorld(sx, sy)
            const nodeId = hitTestNode(world.x, world.y)
            if (!nodeId) return

                const worker = workerRef.current
                if (!worker) return

                    if (pinnedRef.current.has(nodeId)) {
                        pinnedRef.current.delete(nodeId)
                        worker.postMessage({ type: 'unpin', id: nodeId })
                    } else {
                        pinnedRef.current.add(nodeId)
                        const pos = positionsRef.current
                        const idx = nodeIndexRef.current.get(nodeId)
                        if (idx != null) {
                            worker.postMessage({ type: 'pin', id: nodeId, x: pos[idx * 2], y: pos[idx * 2 + 1] })
                        }
                    }
    }, [screenToWorld, hitTestNode])

    // --- Fit to content ---
    const fitToContent = useCallback(() => {
        const canvas = canvasRef.current
        const pos = positionsRef.current
        if (!canvas || pos.length === 0) return

            let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
            for (let i = 0; i < pos.length; i += 2) {
                if (pos[i] < minX) minX = pos[i]
                    if (pos[i] > maxX) maxX = pos[i]
                        if (pos[i + 1] < minY) minY = pos[i + 1]
                            if (pos[i + 1] > maxY) maxY = pos[i + 1]
            }

            const w = canvas.clientWidth
            const h = canvas.clientHeight
            const pad = CANVAS_PADDING
            const contentW = maxX - minX + pad * 2
            const contentH = maxY - minY + pad * 2
            const scale = Math.min(w / contentW, h / contentH, 2)
            const tx = (w - contentW * scale) / 2 - (minX - pad) * scale
            const ty = (h - contentH * scale) / 2 - (minY - pad) * scale

            const targetTransform = zoomIdentity.translate(tx, ty).scale(scale)
            transformRef.current = targetTransform

            const zoomBehavior = zoomBehaviorRef.current
            if (zoomBehavior) {
                select(canvas).transition().duration(300).call(zoomBehavior.transform, targetTransform)
            }
    }, [])

    // Fit on settle
    const wasSettling = useRef(false)
    useEffect(() => {
        if (wasSettling.current && !settling) {
            fitToContent()
        }
        wasSettling.current = settling
    }, [settling, fitToContent])

    // --- Render ---
    const render = useCallback(() => {
        const canvas = canvasRef.current
        if (!canvas) return
            const ctx = canvas.getContext('2d')
            const dpr = window.devicePixelRatio || 1
            const w = canvas.width / dpr
            const h = canvas.height / dpr

            ctx.save()
            ctx.scale(dpr, dpr)
            ctx.clearRect(0, 0, w, h)

            const t = transformRef.current
            ctx.translate(t.x, t.y)
            ctx.scale(t.k, t.k)

            const pos = positionsRef.current
            const ns = nodesRef.current
            const es = edgesRef.current
            const nodeIdx = nodeIndexRef.current
            const selNodes = selectedNodeIdsRef.current
            const selEdges = selectedEdgeIdsRef.current
            const dimNodes = dimmedNodeIdsRef.current
            const dimEdges = dimmedEdgeIdsRef.current
            const lockedNodes = lockedNodeIdsRef.current
            const curve = curveModeRef.current

            // Draw edges
            for (const edge of es) {
                const fromIdx = nodeIdx.get(edge.from)
                const toIdx = nodeIdx.get(edge.to)
                if (fromIdx == null || toIdx == null) continue

                    const x1 = pos[fromIdx * 2]
                    const y1 = pos[fromIdx * 2 + 1]
                    const x2 = pos[toIdx * 2]
                    const y2 = pos[toIdx * 2 + 1]

                    const category = EDGE_KIND_TO_CATEGORY[edge.kind] || 'structural'
    const color = EDGE_COLORS[category]
    const isDimmed = dimEdges && dimEdges.has(edge.id)
    const isSelected = selEdges && selEdges.has(edge.id)

    ctx.globalAlpha = isDimmed ? DIM_OPACITY_EDGE : 1

    if (isSelected) {
        ctx.beginPath()
        if (curve === 'curved') {
            const cp = getControlPoint(x1, y1, x2, y2)
            ctx.moveTo(x1, y1)
            ctx.bezierCurveTo(cp.x, cp.y, cp.x, cp.y, x2, y2)
        } else {
            ctx.moveTo(x1, y1)
            ctx.lineTo(x2, y2)
        }
        ctx.strokeStyle = SELECTION_RING_COLOR
        ctx.lineWidth = 5
        ctx.globalAlpha = isDimmed ? 0.1 : 0.3
        ctx.stroke()
        ctx.globalAlpha = isDimmed ? DIM_OPACITY_EDGE : 1
    }

    ctx.beginPath()
    if (curve === 'curved') {
        const cp = getControlPoint(x1, y1, x2, y2)
        ctx.moveTo(x1, y1)
        ctx.bezierCurveTo(cp.x, cp.y, cp.x, cp.y, x2, y2)
    } else {
        ctx.moveTo(x1, y1)
        ctx.lineTo(x2, y2)
    }
    ctx.strokeStyle = color
    ctx.lineWidth = isSelected ? 3 : 1.5
    ctx.stroke()

    drawArrowhead(ctx, x1, y1, x2, y2, curve, color)
            }

            // Draw nodes
            for (let i = 0; i < ns.length; i++) {
                const node = ns[i]
                const x = pos[i * 2]
                const y = pos[i * 2 + 1]
                const r = NODE_RADIUS[node.kind] || 10
                const shape = NODE_SHAPE[node.kind] || 'circle'
                const fill = NODE_FILL[node.kind] || '#6b7280'

                const isDimmed = dimNodes && dimNodes.has(node.id)
                const isSelected = selNodes && selNodes.has(node.id)
                const isLocked = lockedNodes && lockedNodes.has(node.id)
                const isPinned = pinnedRef.current.has(node.id)

                ctx.globalAlpha = isDimmed ? DIM_OPACITY_NODE : 1

                if (isSelected) {
                    ctx.beginPath()
                    ctx.arc(x, y, r + 4, 0, Math.PI * 2)
                    ctx.strokeStyle = SELECTION_RING_COLOR
                    ctx.lineWidth = SELECTION_RING_WIDTH
                    ctx.stroke()
                }

                ctx.beginPath()
                drawShape(ctx, shape, x, y, r)
                ctx.fillStyle = fill
                ctx.fill()
                ctx.strokeStyle = '#1f2937'
                ctx.lineWidth = 1
                ctx.stroke()

                if (shape === 'circleDot') {
                    ctx.beginPath()
                    ctx.arc(x, y, r * 0.3, 0, Math.PI * 2)
                    ctx.fillStyle = '#ffffff'
                    ctx.fill()
                }

                if (shape === 'circleDashed') {
                    ctx.setLineDash([3, 3])
                    ctx.beginPath()
                    ctx.arc(x, y, r, 0, Math.PI * 2)
                    ctx.strokeStyle = '#1f2937'
                    ctx.lineWidth = 1
                    ctx.stroke()
                    ctx.setLineDash([])
                }

                if (isPinned) {
                    ctx.beginPath()
                    ctx.arc(x, y - r - 4, 3, 0, Math.PI * 2)
                    ctx.fillStyle = SELECTION_RING_COLOR
                    ctx.fill()
                }

                if (isLocked) {
                    ctx.font = LOCK_GLYPH_SIZE + 'px system-ui'
                    ctx.fillStyle = '#1f2937'
                    ctx.textAlign = 'center'
                    ctx.fillText(LOCK_GLYPH, x - r, y - r)
                }

                ctx.font = LABEL_FONT
                ctx.fillStyle = LABEL_COLOR
                ctx.textAlign = 'center'
                ctx.textBaseline = 'top'
                ctx.fillText(node.label, x, y + r + 4)
            }

            ctx.globalAlpha = 1
            ctx.restore()
    }, [])

    // --- Toolbar ---
    const handleCurveToggle = useCallback((mode) => {
        setCurveMode(mode)
    }, [])

    return (
        <div ref={containerRef} className="relative w-full h-full overflow-hidden">
        <canvas
        ref={canvasRef}
        className="w-full h-full"
        onClick={handleClick}
        onDoubleClick={handleDoubleClick}
        />

        <div className="absolute top-2 left-2 flex gap-1">
        <button
        onClick={() => handleCurveToggle('straight')}
        className={`px-2 py-1 text-micro rounded border ${
            curveMode === 'straight'
            ? 'bg-brass/10 border-brass text-brass'
            : 'border-rule text-muted'
        }`}
        >
        Straight
        </button>
        <button
        onClick={() => handleCurveToggle('curved')}
        className={`px-2 py-1 text-micro rounded border ${
            curveMode === 'curved'
            ? 'bg-brass/10 border-brass text-brass'
            : 'border-rule text-muted'
        }`}
        >
        Curved
        </button>
        </div>

        {settling && (
            <div className="absolute top-2 right-2 text-micro text-muted animate-pulse">
            Settling\u2026
            </div>
        )}
        </div>
    )
}

// --- Helper functions ---

function getControlPoint(x1, y1, x2, y2) {
    const mx = (x1 + x2) / 2
    const my = (y1 + y2) / 2
    const dx = x2 - x1
    const dy = y2 - y1
    const dist = Math.sqrt(dx * dx + dy * dy)
    const offset = dist * CURVE_OFFSET_FACTOR
    const nx = -dy / (dist || 1)
    const ny = dx / (dist || 1)
    return { x: mx + nx * offset, y: my + ny * offset }
}

function drawArrowhead(ctx, x1, y1, x2, y2, curve, color) {
    let angle
    if (curve === 'curved') {
        const cp = getControlPoint(x1, y1, x2, y2)
        angle = Math.atan2(y2 - cp.y, x2 - cp.x)
    } else {
        angle = Math.atan2(y2 - y1, x2 - x1)
    }

    const ax = x2 - ARROW_SIZE * Math.cos(angle - ARROW_ANGLE)
    const ay = y2 - ARROW_SIZE * Math.sin(angle - ARROW_ANGLE)
    const bx = x2 - ARROW_SIZE * Math.cos(angle + ARROW_ANGLE)
    const by = y2 - ARROW_SIZE * Math.sin(angle + ARROW_ANGLE)

    ctx.beginPath()
    ctx.moveTo(x2, y2)
    ctx.lineTo(ax, ay)
    ctx.lineTo(bx, by)
    ctx.closePath()
    ctx.fillStyle = color
    ctx.fill()
}

function drawShape(ctx, shape, x, y, r) {
    switch (shape) {
        case 'circle':
        case 'circleDot':
        case 'circleDashed':
            ctx.arc(x, y, r, 0, Math.PI * 2)
            break
        case 'roundedRect':
            roundRect(ctx, x - r, y - r * 0.7, r * 2, r * 1.4, 3)
            break
        case 'roundedRectWide':
            roundRect(ctx, x - r, y - r * 0.5, r * 2, r, 4)
            break
        case 'roundedRectTall':
            roundRect(ctx, x - r * 0.7, y - r, r * 1.4, r * 2, 3)
            break
        case 'diamond':
            ctx.moveTo(x, y - r)
            ctx.lineTo(x + r, y)
            ctx.lineTo(x, y + r)
            ctx.lineTo(x - r, y)
            ctx.closePath()
            break
        case 'hexagon':
            for (let i = 0; i < 6; i++) {
                const a = (Math.PI / 3) * i - Math.PI / 6
                const px = x + r * Math.cos(a)
                const py = y + r * Math.sin(a)
                if (i === 0) ctx.moveTo(px, py)
                    else ctx.lineTo(px, py)
            }
            ctx.closePath()
            break
        case 'triangle':
            ctx.moveTo(x, y - r)
            ctx.lineTo(x + r * 0.866, y + r * 0.5)
            ctx.lineTo(x - r * 0.866, y + r * 0.5)
            ctx.closePath()
            break
        default:
            ctx.arc(x, y, r, 0, Math.PI * 2)
    }
}

function roundRect(ctx, x, y, w, h, radius) {
    ctx.moveTo(x + radius, y)
    ctx.lineTo(x + w - radius, y)
    ctx.arcTo(x + w, y, x + w, y + radius, radius)
    ctx.lineTo(x + w, y + h - radius)
    ctx.arcTo(x + w, y + h, x + w - radius, y + h, radius)
    ctx.lineTo(x + radius, y + h)
    ctx.arcTo(x, y + h, x, y + h - radius, radius)
    ctx.lineTo(x, y + radius)
    ctx.arcTo(x, y, x + radius, y, radius)
}

function pointToSegmentDist(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1
    const dy = y2 - y1
    const lenSq = dx * dx + dy * dy
    if (lenSq === 0) return Math.sqrt((px - x1) ** 2 + (py - y1) ** 2)
        let t = ((px - x1) * dx + (py - y1) * dy) / lenSq
        t = Math.max(0, Math.min(1, t))
        const cx = x1 + t * dx
        const cy = y1 + t * dy
        return Math.sqrt((px - cx) ** 2 + (py - cy) ** 2)
}
