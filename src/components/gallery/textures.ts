/**
 * Loads poster textures through the Next.js image optimizer at the size each
 * poster is actually shown (the source flyers are 3–4.5 MB PNGs).
 *
 * Every poster keeps a small base texture for good (all of them fit in about
 * 27 MB), so the wall never shows blank tiles. Posters near the centre get a
 * sharper texture on top; those are dropped again, oldest first, when they
 * exceed a memory budget.
 */

/** Widths the default Next.js image config allows (imageSizes + deviceSizes). */
export const TIERS = [128, 256, 384, 640, 828, 1080] as const

/** The tier every poster keeps resident. */
const BASE_TIER = 1 // 256w

export function optimizedUrl(src: string, width: number) {
  return `/_next/image?url=${encodeURIComponent(src)}&w=${width}&q=75`
}

export function tierFor(px: number) {
  for (let i = 0; i < TIERS.length; i++) if (TIERS[i] >= px * 0.9) return i
  return TIERS.length - 1
}

interface Slot {
  tex: WebGLTexture
  /** The image it was made from ('' for a painted tile). */
  url: string
  tier: number
  width: number
  height: number
  bytes: number
}

interface Entry {
  base: Slot | null
  hi: Slot | null
  /** Tier currently being fetched or waiting to upload, or −1. */
  loading: number
  /** Highest tier wanted this frame (−1: not on screen). */
  wanted: number
  priority: number
  lastUsed: number
  failures: number
}

interface Upload {
  item: number
  tier: number
  img: HTMLImageElement
  url: string
}

export interface TextureOptions {
  /** Budget for the sharper, evictable textures. */
  hiBudgetBytes: number
  maxInflight: number
  /** Called when a fetch settles, so the engine wakes up. */
  onReady: () => void
}

export interface TextureInfo {
  tex: WebGLTexture
  /** Natural aspect ratio (width / height) of the loaded image. */
  aspect: number
}

export class TextureManager {
  private gl: WebGL2RenderingContext
  private covers: string[]
  private opts: TextureOptions
  private entries: Entry[]
  private uploads: Upload[] = []
  private inflight = 0
  private destroyed = false
  private frame = 0
  private seeded = new Map<number, { url: string; tier: number }>()

  constructor(
    gl: WebGL2RenderingContext,
    covers: string[],
    opts: TextureOptions,
  ) {
    this.gl = gl
    this.covers = covers
    this.opts = opts
    this.entries = covers.map(() => ({
      base: null,
      hi: null,
      loading: -1,
      wanted: -1,
      priority: Infinity,
      lastUsed: -1,
      failures: 0,
    }))
  }

  /**
   * Use an already-downloaded URL (e.g. the server-rendered hero poster's
   * currentSrc) for an item's first load, so it comes from the browser cache.
   */
  seed(item: number, url: string) {
    let width = 640
    try {
      width = Number(new URL(url, location.href).searchParams.get('w')) || width
    } catch {}
    this.seeded.set(item, { url, tier: tierFor(width) })
  }

  beginFrame() {
    this.frame++
    for (const e of this.entries) {
      e.wanted = -1
      e.priority = Infinity
    }
  }

  /** Ask for a texture good enough for `px` device pixels of width. Lower priority loads first. */
  want(item: number, px: number, priority: number) {
    const e = this.entries[item]
    e.wanted = Math.max(e.wanted, BASE_TIER, tierFor(px))
    e.priority = Math.min(e.priority, priority)
    e.lastUsed = this.frame
  }

  /**
   * URL of the sharpest image of an item uploaded so far (so the browser has
   * it cached), or null for painted tiles and posters not loaded yet.
   */
  src(item: number): string | null {
    const e = this.entries[item]
    return (e.hi ?? e.base)?.url || null
  }

  get(item: number): TextureInfo | null {
    const e = this.entries[item]
    const slot = e.hi ?? e.base
    if (!slot) return null
    return { tex: slot.tex, aspect: slot.width / slot.height }
  }

  /** Start fetches and upload decoded images. Returns true if anything changed on screen. */
  update(maxUploads = 2): boolean {
    this.startLoads()
    let changed = false
    for (let i = 0; i < maxUploads && this.uploads.length; i++) {
      this.upload(this.uploads.shift()!)
      changed = true
    }
    if (changed) this.enforceBudget()
    return changed
  }

  /** Decoded images waiting for the GPU (network waits don't need frames). */
  get hasUploads() {
    return this.uploads.length > 0
  }

  private startLoads() {
    if (this.inflight >= this.opts.maxInflight) return
    const queue: { item: number; tier: number; key: number }[] = []
    this.entries.forEach((e, item) => {
      // Painted tiles (no cover URL) get their texture through setCustom().
      if (
        !this.covers[item] ||
        e.wanted < 0 ||
        e.loading >= 0 ||
        e.failures > 2
      )
        return
      const seeded = this.seeded.get(item)
      if (seeded) {
        queue.push({ item, tier: seeded.tier, key: -1 })
      } else if (!e.base) {
        // Something on screen first: the base tier, nearest the centre first.
        queue.push({ item, tier: BASE_TIER, key: e.priority })
      } else if (e.wanted > (e.hi?.tier ?? BASE_TIER)) {
        queue.push({ item, tier: e.wanted, key: 1e6 + e.priority })
      }
    })
    queue.sort((a, b) => a.key - b.key)
    for (const q of queue) {
      if (this.inflight >= this.opts.maxInflight) break
      this.load(q.item, q.tier)
    }
  }

  private load(item: number, tier: number) {
    const e = this.entries[item]
    e.loading = tier
    this.inflight++
    const seeded = this.seeded.get(item)
    this.seeded.delete(item)
    const img = new Image()
    img.decoding = 'async'
    const url = seeded?.url ?? optimizedUrl(this.covers[item], TIERS[tier])
    img.src = url
    img
      .decode()
      .then(() => {
        // Stays "loading" until uploaded, so it isn't fetched twice.
        if (!this.destroyed) this.uploads.push({ item, tier, img, url })
      })
      .catch(() => {
        e.failures++
        e.loading = -1
      })
      .finally(() => {
        this.inflight--
        if (!this.destroyed) this.opts.onReady()
      })
  }

  private upload({ item, tier, img, url }: Upload) {
    const gl = this.gl
    const e = this.entries[item]
    e.loading = -1
    if (gl.isContextLost()) return
    const isBase = tier <= BASE_TIER
    if (isBase ? e.base : e.hi && e.hi.tier >= tier) return
    const slot = this.createSlot(
      img,
      img.naturalWidth,
      img.naturalHeight,
      tier,
      url,
    )
    if (!slot) return
    if (isBase) {
      e.base = slot
    } else {
      if (e.hi) gl.deleteTexture(e.hi.tex)
      e.hi = slot
    }
  }

  /**
   * Use a picture drawn in the browser (the about/camp/teaser tiles) as an
   * item's texture. Replaces any previous one, e.g. after a theme switch.
   */
  setCustom(item: number, source: HTMLCanvasElement) {
    const e = this.entries[item]
    if (this.gl.isContextLost()) return
    const slot = this.createSlot(
      source,
      source.width,
      source.height,
      BASE_TIER,
      '',
    )
    if (!slot) return
    if (e.base) this.gl.deleteTexture(e.base.tex)
    e.base = slot
  }

  /**
   * Copies a painted tile's canvas, redrawn, into the texture it already
   * has (no new texture, no reallocation): a live tile's next frame. Falls
   * back to `setCustom` the first time or when the size changed.
   */
  updateCustom(item: number, source: HTMLCanvasElement) {
    const gl = this.gl
    if (gl.isContextLost()) return
    const slot = this.entries[item].base
    if (
      !slot ||
      slot.url !== '' ||
      slot.width !== source.width ||
      slot.height !== source.height
    ) {
      this.setCustom(item, source)
      return
    }
    gl.bindTexture(gl.TEXTURE_2D, slot.tex)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, source)
    gl.generateMipmap(gl.TEXTURE_2D)
  }

  private createSlot(
    source: TexImageSource,
    width: number,
    height: number,
    tier: number,
    url: string,
  ): Slot | null {
    const gl = this.gl
    const tex = gl.createTexture()
    if (!tex) return null
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(
      gl.TEXTURE_2D,
      gl.TEXTURE_MIN_FILTER,
      gl.LINEAR_MIPMAP_LINEAR,
    )
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    const aniso = gl.getExtension('EXT_texture_filter_anisotropic')
    if (aniso)
      gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4)
    return {
      tex,
      url,
      tier,
      width,
      height,
      bytes: Math.round(width * height * 4 * 1.34),
    }
  }

  /** Drop the sharp textures that haven't been on screen recently; the base tier stays. */
  private enforceBudget() {
    let total = this.entries.reduce((sum, e) => sum + (e.hi?.bytes ?? 0), 0)
    if (total <= this.opts.hiBudgetBytes) return
    const victims = this.entries
      .filter((e) => e.hi && this.frame - e.lastUsed > 30)
      .sort((a, b) => a.lastUsed - b.lastUsed || b.hi!.bytes - a.hi!.bytes)
    for (const e of victims) {
      if (total <= this.opts.hiBudgetBytes) break
      total -= e.hi!.bytes
      this.gl.deleteTexture(e.hi!.tex)
      e.hi = null
    }
  }

  /** After a lost WebGL context: forget GPU objects, keep everything else. */
  reset() {
    for (const e of this.entries) {
      e.base = null
      e.hi = null
      e.loading = -1
    }
    this.uploads.length = 0
  }

  destroy() {
    this.destroyed = true
    if (!this.gl.isContextLost()) {
      for (const e of this.entries) {
        if (e.base) this.gl.deleteTexture(e.base.tex)
        if (e.hi) this.gl.deleteTexture(e.hi.tex)
      }
    }
    this.uploads.length = 0
  }
}
