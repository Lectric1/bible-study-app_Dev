// frontend/src/utils/spatialHash.js

/**
 * Uniform-grid spatial hash for O(1) neighborhood queries.
 * Cell size should be ~2× average node radius.
 * Query returns all items whose bounding circle intersects
 * the 3×3 cell neighborhood around (x, y).
 */
export class SpatialHash {
  constructor(cellSize) {
    this.cellSize = cellSize
    this.grid = new Map()
  }

  _key(cx, cy) {
    return cx + ',' + cy
  }

  _cell(x, y) {
    return [Math.floor(x / this.cellSize), Math.floor(y / this.cellSize)]
  }

  /**
   * Insert an item. `r` is its radius (for boundary queries).
   * An item is inserted into every cell its bounding box overlaps.
   */
  insert(id, x, y, r) {
    const [minCx, minCy] = this._cell(x - r, y - r)
    const [maxCx, maxCy] = this._cell(x + r, y + r)
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cy = minCy; cy <= maxCy; cy++) {
        const key = this._key(cx, cy)
        if (!this.grid.has(key)) this.grid.set(key, [])
        this.grid.get(key).push({ id, x, y, r })
      }
    }
  }

  /**
   * Query all items in the 3×3 neighborhood around (x, y).
   * Returns an array of { id, x, y, r }.
   */
  query(x, y) {
    const [cx, cy] = this._cell(x, y)
    const results = []
    const seen = new Set()
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const key = this._key(cx + dx, cy + dy)
        const cell = this.grid.get(key)
        if (!cell) continue
        for (const item of cell) {
          if (!seen.has(item.id)) {
            seen.add(item.id)
            results.push(item)
          }
        }
      }
    }
    return results
  }

  /**
   * Rebuild the hash from a flat array of { id, x, y, r }.
   */
  rebuild(items) {
    this.grid = new Map()
    for (const item of items) {
      this.insert(item.id, item.x, item.y, item.r)
    }
  }

  clear() {
    this.grid = new Map()
  }

  get size() {
    let count = 0
    const seen = new Set()
    for (const cell of this.grid.values()) {
      for (const item of cell) {
        if (!seen.has(item.id)) {
          seen.add(item.id)
          count++
        }
      }
    }
    return count
  }
}
