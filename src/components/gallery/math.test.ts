import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  cellCenter,
  cellItem,
  chooseStride,
  galleryOrder,
  HORIZON,
  lensAngle,
  lensBounds,
  lensForward,
  lensInverse,
  lensInverseClamped,
  lensInverseSoft,
  lensScale,
  mod,
  nearestCell,
  nearestCopy,
  proximityLoudness,
  loudnessToGain,
  copyDistance,
  rubberClamp,
  rimDistance,
  rubberUnclamp,
  shortestPeriod,
  sinc,
  VelocityTracker,
  type Lattice,
  type Lens,
} from './math.ts'
import { Spring } from './spring.ts'

const close = (a: number, b: number, eps = 1e-6) =>
  assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`)

describe('lens (ball)', () => {
  const lens: Lens = { s: 1.27, R: 800 }
  const points = [
    [0, 0],
    [10, -20],
    [350, 280],
    [-600, 500],
    [900, -300],
    [-1, 1200],
    [1230, 50],
  ]

  it('magnifies the centre by s, the same in x and y', () => {
    const [x] = lensForward(0.01, 0, lens)
    const [, y] = lensForward(0, 0.01, lens)
    close(x / 0.01, 1.27, 1e-9)
    close(y / 0.01, 1.27, 1e-9)
    close(lensScale(0, 0, lens), 1.27)
  })

  it('wraps distance d onto the angle d/R and shows it at s·R·sin(d/R)', () => {
    for (const [x, y] of points) {
      const d = Math.hypot(x, y)
      if (d === 0 || d / lens.R >= HORIZON) continue
      const [sx, sy] = lensForward(x, y, lens)
      close(Math.hypot(sx, sy), lens.s * lens.R * Math.sin(d / lens.R), 1e-9)
      close(Math.atan2(sy, sx), Math.atan2(y, x), 1e-12) // direction kept
      close(lensAngle(x, y, lens), d / lens.R)
      close(rimDistance(sx, sy, lens), Math.sin(d / lens.R), 1e-12)
    }
  })

  it('is isotropic: the same in every direction', () => {
    for (const d of [100, 500, 1100]) {
      const [ax] = lensForward(d, 0, lens)
      const [, by] = lensForward(0, d, lens)
      const [cx, cy] = lensForward(d / Math.SQRT2, d / Math.SQRT2, lens)
      close(ax, by, 1e-9)
      close(Math.hypot(cx, cy), ax, 1e-9)
    }
  })

  it('does not depend on the screen, only on s and R', () => {
    const big = { ...lens, R: 1600 }
    const [a] = lensForward(300, 0, lens)
    const [b] = lensForward(600, 0, big)
    close(b, 2 * a, 1e-9) // scaling R scales the picture
  })

  it('inverse undoes forward exactly, everywhere on the front of the ball', () => {
    for (const [x, y] of points) {
      if (lensAngle(x, y, lens) >= HORIZON * 0.999) continue
      const [sx, sy] = lensForward(x, y, lens)
      const inv = lensInverse(sx, sy, lens)
      assert.ok(inv, `(${x}, ${y})`)
      close(inv[0], x, 1e-9 * Math.max(1, Math.abs(x)))
      close(inv[1], y, 1e-9 * Math.max(1, Math.abs(y)))
    }
    // And screen → view → screen, on a dense grid inside the rim.
    const rim = lens.s * lens.R
    for (let i = -20; i <= 20; i++) {
      for (let j = -20; j <= 20; j++) {
        const sx = (i / 20) * rim * 0.999
        const sy = (j / 20) * rim * 0.999
        const v = lensInverse(sx, sy, lens)
        if (!v) {
          assert.ok(Math.hypot(sx, sy) >= rim)
          continue
        }
        const [bx, by] = lensForward(v[0], v[1], lens)
        close(bx, sx, 1e-7)
        close(by, sy, 1e-7)
      }
    }
  })

  it('keeps a centred square square; round the ball posters shrink both ways', () => {
    const [w] = lensForward(150, 0, lens)
    const [, h] = lensForward(0, 150, lens)
    close(w, h, 1e-12)
    const [cx, cy] = lensForward(150, 150, lens)
    close(cx, cy, 1e-12)
    // A poster to the right of the centre: narrower (cos θ) and shorter (sin θ / θ).
    const x = 500
    const [l] = lensForward(x - 1, 0, lens)
    const [r] = lensForward(x + 1, 0, lens)
    const [, t] = lensForward(x, -1, lens)
    const [, b] = lensForward(x, 1, lens)
    const th = x / lens.R
    close((r - l) / 2, lens.s * Math.cos(th), 1e-5)
    close((b - t) / 2, lens.s * sinc(th), 1e-5)
    assert.ok((r - l) / 2 < (b - t) / 2 && (b - t) / 2 < lens.s)
  })

  it('hides what lies past the rim and never folds back', () => {
    const rim = lens.s * lens.R
    assert.equal(lensInverse(rim * 1.001, 0, lens), null)
    assert.equal(lensInverse(rim * 0.8, rim * 0.8, lens), null)
    assert.ok(lensInverse(rim * 0.999, 0, lens))
    // Past the horizon a point stays on the rim, in its own direction.
    const [fx, fy] = lensForward(5000, 3000, lens)
    close(Math.hypot(fx, fy), rim, 1e-9)
    close(Math.atan2(fy, fx), Math.atan2(3000, 5000), 1e-12)
    // Screen radius grows monotonically up to the rim, then stays.
    let prev = -1
    for (let x = 0; x < 3000; x += 10) {
      const [sx] = lensForward(x, 0, lens)
      if (x / lens.R < HORIZON) assert.ok(sx > prev)
      else close(sx, rim, 1e-9)
      prev = sx
    }
    // A clamped inverse pulls outside points onto the rim (θ = π/2).
    const [cx, cy] = lensInverseClamped(rim * 2, rim, lens)
    close(lensAngle(cx, cy, lens), HORIZON, 1e-9)
    close(Math.atan2(cy, cx), Math.atan2(1, 2), 1e-12)
  })

  it('soft inverse matches inside and keeps going past the rim', () => {
    const [sx, sy] = lensForward(300, -200, lens)
    const a = lensInverseSoft(sx, sy, lens)
    close(a[0], 300, 1e-6)
    close(a[1], -200, 1e-6)
    // No jump where it hands over to the straight continuation.
    const rim = lens.s * lens.R
    const [u] = lensInverseSoft(rim * 0.9 - 1e-6, 0, lens)
    const [v] = lensInverseSoft(rim * 0.9 + 1e-6, 0, lens)
    close(u, v, 1e-3)
    let prev = -Infinity
    for (let x = 0; x < 3 * lens.s * lens.R; x += 25) {
      const [vx] = lensInverseSoft(x, 0, lens)
      assert.ok(vx > prev && Number.isFinite(vx))
      prev = vx
    }
  })

  it('finds the part of the plane a screen rectangle shows', () => {
    // A phone-sized screen inside the rim: the box spans its corners' preimages.
    const b = lensBounds(lens, -195, -420, 195, 424)
    const corner = lensInverse(195, 424, lens)!
    close(b.x1, corner[0], 1e-6)
    close(b.y1, corner[1], 1e-6)
    // A screen wider than the ball: its rim (θ = π/2) bounds what shows.
    const w = lensBounds(lens, -2000, -300, 2000, 300)
    close(w.x1, HORIZON * lens.R, 1e-6)
    close(w.x0, -HORIZON * lens.R, 1e-6)
    // Every visible screen point maps inside the box.
    for (let i = 0; i < 200; i++) {
      const sx = -2000 + ((i * 37) % 4000)
      const sy = -300 + ((i * 53) % 600)
      const v = lensInverse(sx, sy, lens)
      if (!v) continue
      assert.ok(v[0] >= w.x0 - 1e-6 && v[0] <= w.x1 + 1e-6)
      assert.ok(v[1] >= w.y0 - 1e-6 && v[1] <= w.y1 + 1e-6)
    }
  })

  it('sinc is sin(t)/t and 1 at the centre', () => {
    close(sinc(0), 1)
    close(sinc(1e-6), 1)
    close(sinc(1), Math.sin(1))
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

describe('sound from a poster', () => {
  const level = (cells: number) => proximityLoudness(cells, 0.1, 3, 1.25)

  it('is all there in the middle and settles on the floor from the range out', () => {
    assert.equal(level(0), 1)
    close(level(3), 0.1)
    close(level(7.5), 0.1)
    close(level(-1), 1)
    assert.equal(level(Infinity), 0, 'not on the wall at all')
    assert.equal(level(Number.NaN), 0)
    close(proximityLoudness(2, 0.1, 0, 1.25), 0.1)
  })

  it('falls off gently and smoothly', () => {
    close(level(1), 0.1 + 0.9 * (2 / 3) ** 1.25)
    assert.ok(Math.abs(level(1) - 0.6) < 0.06, 'a neighbour: about 60 %')
    assert.ok(Math.abs(level(2) - 0.35) < 0.04, 'two out: about a third')
    let prev = 1
    for (let i = 1; i < 60; i++) {
      const v = level(i * 0.05)
      assert.ok(v < prev && v > 0.1, 'keeps getting quieter, above the floor')
      assert.ok(prev - v < 0.06, 'no steps')
      prev = v
    }
    assert.ok(level(2.999) - 0.1 < 1e-3, 'meets the floor without a step')
  })

  it('turns loudness into signal at 10 dB per halving', () => {
    assert.equal(loudnessToGain(1), 1)
    assert.equal(loudnessToGain(0), 0)
    assert.equal(loudnessToGain(-0.2), 0)
    assert.equal(loudnessToGain(Number.NaN), 0)
    assert.equal(loudnessToGain(2), 1)
    const db = (g: number) => 20 * Math.log10(g)
    close(db(loudnessToGain(0.5)), -10, 1e-9)
    close(db(loudnessToGain(0.25)), -20, 1e-9)
    close(db(loudnessToGain(0.1)), -33.22, 0.01)
  })
})

describe('copyDistance', () => {
  const n = 55
  const stride = chooseStride(n, 1.4)
  const lat: Lattice = { n, stride, cw: 100, ch: 140, shear: 50 }

  it('is the distance to the nearest copy, in cells, by brute force', () => {
    for (const [x, y] of [
      [0, 0],
      [37, -61],
      [3333, -777],
      [-12000, 9000],
    ]) {
      for (let slot = 0; slot < n; slot += 4) {
        let brute = Infinity
        const [c0, r0] = nearestCell(x, y, lat)
        for (let rr = r0 - 40; rr <= r0 + 40; rr++) {
          for (let cc = c0 - 80; cc <= c0 + 80; cc++) {
            if (cellItem(cc, rr, lat) !== slot) continue
            const [bx, by] = cellCenter(cc, rr, lat)
            brute = Math.min(
              brute,
              Math.hypot((bx - x) / lat.cw, (by - y) / lat.ch),
            )
          }
        }
        close(copyDistance(slot, x, y, lat), brute, 1e-9)
      }
    }
  })

  it('counts a neighbour as about one cell', () => {
    const slot = cellItem(0, 0, lat)
    const [x, y] = cellCenter(0, 0, lat)
    close(copyDistance(slot, x, y, lat), 0)
    const [rx, ry] = cellCenter(-1, 0, lat)
    close(copyDistance(slot, rx, ry, lat), 1)
    const [dx, dy] = cellCenter(0, 1, lat)
    close(copyDistance(slot, dx, dy, lat), Math.hypot(0.5, 1))
  })
})
