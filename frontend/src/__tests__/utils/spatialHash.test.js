// frontend/src/__tests__/utils/spatialHash.test.js
import { describe, it, expect } from 'vitest'
import { SpatialHash } from '../../utils/spatialHash'

describe('SpatialHash', () => {
  it('returns empty array for empty hash', () => {
    const hash = new SpatialHash(20)
    expect(hash.query(0, 0)).toEqual([])
  })

  it('inserts and finds a single item', () => {
    const hash = new SpatialHash(20)
    hash.insert('a', 10, 10, 8)
    const results = hash.query(10, 10)
    expect(results).toHaveLength(1)
    expect(results[0].id).toBe('a')
  })

  it('finds items in adjacent cells (3×3 neighborhood)', () => {
    const hash = new SpatialHash(20)
    // Item at (25, 25) is in cell (1, 1)
    hash.insert('far', 25, 25, 8)
    // Query at (15, 15) is in cell (0, 0) → 3×3 covers cells (-1..1, -1..1)
    const results = hash.query(15, 15)
    expect(results.map((r) => r.id)).toContain('far')
  })

  it('does not find items far away', () => {
    const hash = new SpatialHash(20)
    hash.insert('far', 100, 100, 8)
    const results = hash.query(0, 0)
    expect(results).not.toContainEqual(expect.objectContaining({ id: 'far' }))
  })

  it('handles items spanning multiple cells', () => {
    const hash = new SpatialHash(10)
    // Item at (10, 10) with r=10 spans cells (0,0) through (2,2)
    hash.insert('big', 10, 10, 10)
    // Query from cell (0,0) should find it
    expect(hash.query(5, 5).map((r) => r.id)).toContain('big')
    // Query from cell (2,2) should find it
    expect(hash.query(25, 25).map((r) => r.id)).toContain('big')
    // Query from cell (4,4) should NOT find it (3×3 covers 3..5, item in 0..2)
    expect(hash.query(45, 45).map((r) => r.id)).not.toContain('big')
  })

  it('rebuild clears previous state and inserts new items', () => {
    const hash = new SpatialHash(20)
    hash.insert('old', 5, 5, 8)
    hash.rebuild([{ id: 'new1', x: 50, y: 50, r: 8 }, { id: 'new2', x: 55, y: 55, r: 8 }])
    expect(hash.query(5, 5)).toEqual([])
    expect(hash.query(50, 50).map((r) => r.id)).toEqual(expect.arrayContaining(['new1', 'new2']))
  })

  it('clear removes all items', () => {
    const hash = new SpatialHash(20)
    hash.insert('a', 10, 10, 8)
    hash.clear()
    expect(hash.query(10, 10)).toEqual([])
  })

  it('size counts unique items (not cell duplicates)', () => {
    const hash = new SpatialHash(10)
    // This item spans 4 cells but counts as 1
    hash.insert('a', 10, 10, 10)
    expect(hash.size).toBe(1)
  })

  it('handles negative coordinates', () => {
    const hash = new SpatialHash(20)
    hash.insert('neg', -10, -10, 8)
    const results = hash.query(-10, -10)
    expect(results.map((r) => r.id)).toContain('neg')
  })

  it('handles items exactly on cell boundaries', () => {
    const hash = new SpatialHash(10)
    // Item at (10, 10) with r=0 is exactly on the boundary of cells (0,0) and (1,1)
    hash.insert('boundary', 10, 10, 0)
    // Query from either adjacent cell should find it
    expect(hash.query(9, 9).map((r) => r.id)).toContain('boundary')
    expect(hash.query(11, 11).map((r) => r.id)).toContain('boundary')
  })

  it('handles large number of items without duplicates in query', () => {
    const hash = new SpatialHash(50)
    const items = []
    for (let i = 0; i < 200; i++) {
      const x = (i % 20) * 10
      const y = Math.floor(i / 20) * 10
      items.push({ id: 'n' + i, x, y, r: 8 })
    }
    hash.rebuild(items)
    // Query a dense area — should return items but no duplicates
    const results = hash.query(50, 50)
    const ids = results.map((r) => r.id)
    expect(new Set(ids).size).toBe(ids.length)
  })
})
