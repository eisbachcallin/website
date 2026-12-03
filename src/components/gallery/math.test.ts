import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  cellCenter,
  cellItem,
  chooseStride,
  galleryOrder,
  lensForward,
  lensHorizon,
  lensInverse,
  lensScale,
  mod,
  nearestCell,
  nearestCopy,
  rubberClamp,
  rubberUnclamp,
  shortestPeriod,
  VelocityTracker,
  type Lattice,
  type Lens,
} from './math.ts'
import { Spring } from './spring.ts'

const close = (a: number, b: number, eps = 1e-6) =>
  assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`)

describe('lens', () => {
  const lens: Lens = { s: 1.35, lx: 400, ly: 300, mode: 0 }

  it('magnifies the centre by s and keeps the lens edge in place', () => {
    close(lensScale(0, 1.35), 1.35)
    close(lensScale(1, 1.35), 1)
    const [x] = lensForward(400, 0, lens)
    close(x, 400)
  })

  it('inverse undoes forward (round bubble and row bulge)', () => {
    for (const mode of [0, 0.5, 1]) {
      const l = { ...lens, mode }
      for (const [x, y] of [
        [0, 0],
        [10, -20],
        [350, 280],
        [-900, 600],
        [2000, -1500],
      ]) {
        const [sx, sy] = lensForward(x, y, l)
        const inv = lensInverse(sx, sy, l)
        assert.ok(inv)
        close(inv[0], x, 1e-6 * Math.max(1, Math.abs(x)))
        close(inv[1], y, 1e-6 * Math.max(1, Math.abs(y)))
      }
    }
  })

  it('maps the infinite plane inside a finite horizon', () => {
    const [far] = lensForward(1e7, 0, lens)
    assert.ok(far / lens.lx < lensHorizon(lens.s))
    assert.equal(
      lensInverse(lens.lx * lensHorizon(lens.s) * 1.01, 0, lens),
      null,
    )
  })

  it('is the identity when s = 1', () => {
    const [x, y] = lensForward(123, -45, { ...lens, s: 1 })
    close(x, 123)
    close(y, -45)
  })

  it('never folds: screen radius grows monotonically with view radius', () => {
    let prev = -1
    for (let x = 0; x < 5000; x += 10) {
      const [sx] = lensForward(x, 0, lens)
      assert.ok(sx > prev)
      prev = sx
    }
  })
})

describe('wrap-around grid', () => {
  const n = 55
  const stride = chooseStride(n, 1.4)
  const lat: Lattice = { n, stride, cw: 100, ch: 140, shear: 50 }

  it('is a torus: both periods land on the same item', () => {
    for (let c = -30; c < 30; c += 7) {
      for (let r = -20; r < 20; r += 3) {
        const i = cellItem(c, r, lat)
        assert.equal(cellItem(c + n, r, lat), i)
        assert.equal(cellItem(c - stride, r + 1, lat), i)
      }
    }
  })

  it('shows every item exactly once per n consecutive cells in a row', () => {
    const seen = new Set<number>()
    for (let c = 0; c < n; c++) seen.add(cellItem(c, 5, lat))
    assert.equal(seen.size, n)
  })

  it('walking far enough in any direction returns to the start item', () => {
    // Straight right: n cells. Straight down: n rows.
    assert.equal(cellItem(n, 0, lat), cellItem(0, 0, lat))
    assert.equal(cellItem(0, n, lat), cellItem(0, 0, lat))
    assert.equal(cellItem(-n, -n, lat), cellItem(0, 0, lat))
  })

  it('chooses a stride that keeps repeats far apart', () => {
    const best = shortestPeriod(n, stride, 1.4)
    assert.ok(best > 7, `shortest period ${best} cells`)
    assert.ok(best >= shortestPeriod(n, 1, 1.4))
    assert.ok(best >= shortestPeriod(n, 2, 1.4))
  })

  it('nearestCell finds the cell under a point', () => {
    for (let c = -5; c <= 5; c++) {
      for (let r = -5; r <= 5; r++) {
        const [x, y] = cellCenter(c, r, lat)
        assert.deepEqual(nearestCell(x + 20, y - 30, lat), [c, r])
      }
    }
  })

  it('nearestCopy returns a cell showing that item, nearest to the point', () => {
    for (const [x, y] of [
      [0, 0],
      [3333, -777],
      [-12000, 9000],
    ]) {
      for (let item = 0; item < n; item += 6) {
        const [c, r] = nearestCopy(item, x, y, lat)
        assert.equal(cellItem(c, r, lat), item)
        const [cx, cy] = cellCenter(c, r, lat)
        const d = Math.hypot(cx - x, cy - y)
        // brute force over a big window
        let brute = Infinity
        const [c0, r0] = nearestCell(x, y, lat)
        for (let rr = r0 - 40; rr <= r0 + 40; rr++) {
          for (let cc = c0 - 80; cc <= c0 + 80; cc++) {
            if (cellItem(cc, rr, lat) !== item) continue
            const [bx, by] = cellCenter(cc, rr, lat)
            brute = Math.min(brute, Math.hypot(bx - x, by - y))
          }
        }
        close(d, brute, 1e-6)
      }
    }
  })

  it('handles any number of posters', () => {
    for (const count of [1, 2, 3, 10, 56, 57, 120]) {
      const s = chooseStride(count, 1.4)
      assert.ok(s >= 1 && s < Math.max(2, count))
    }
  })
})

describe('order', () => {
  it('puts the featured item in the centre and shuffles the rest', () => {
    const order = galleryOrder(55, 12, 42)
    assert.equal(order[0], 12)
    assert.equal(new Set(order).size, 55)
    assert.deepEqual(galleryOrder(55, 12, 42), order) // deterministic per seed
    assert.notDeepEqual(galleryOrder(55, 12, 43), order)
  })

  it('pins special tiles to their slots and still uses every item once', () => {
    const pinned = new Map([
      [55, 1],
      [56, 40],
      [57, 40], // collision → next free slot
      [12, 3], // featured can't be moved
    ])
    const order = galleryOrder(58, 12, 7, pinned)
    assert.equal(order[0], 12)
    assert.equal(order[1], 55)
    assert.equal(order[40], 56)
    assert.equal(order[41], 57)
    assert.equal(new Set(order).size, 58)
    assert.ok(order.every((i) => i >= 0 && i < 58))
  })
})

describe('motion helpers', () => {
  it('rubber band resists and is invertible', () => {
    const v = rubberClamp(-300, 0, 1000, 400)
    assert.ok(v < 0 && v > -300)
    close(rubberUnclamp(v, 0, 1000, 400), -300, 1e-6)
    assert.equal(rubberClamp(500, 0, 1000, 400), 500)
  })

  it('velocity tracker ignores a pause before release', () => {
    const vt = new VelocityTracker()
    vt.add(0, 0, 0)
    vt.add(16, 16, 0)
    vt.add(32, 32, 0)
    const [vx] = vt.velocity(40)
    close(vx, 1000, 1e-6)
    assert.deepEqual(vt.velocity(200), [0, 0])
  })

  it('mod handles negatives', () => {
    assert.equal(mod(-1, 55), 54)
    assert.equal(mod(110, 55), 0)
  })
})

describe('spring', () => {
  it('settles on its target, overshooting when under-damped', () => {
    const s = new Spring(0, 200, Spring.dampingFor(200, 0.5), 0.001)
    s.target = 1
    let max = 0
    for (let i = 0; i < 240; i++) {
      s.step(1 / 60)
      max = Math.max(max, s.value)
    }
    assert.ok(max > 1.1, 'bounces past the target')
    assert.ok(s.atRest)
    close(s.value, 1, 1e-3)
  })

  it('is frame-rate independent', () => {
    const run = (fps: number) => {
      const s = new Spring(0, 180, 16)
      s.target = 100
      for (let t = 0; t < 0.25; t += 1 / fps) s.step(1 / fps)
      return s.value
    }
    close(run(30), run(120), 1.5)
  })
})
