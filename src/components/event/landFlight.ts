import type { FlyerFlight } from '@/lib/flyerTransition'
import { springEasing } from './spring'

export interface Landing {
  /**
   * Stop and hand over to the real poster right away: on unmount, or when the
   * layout changes mid-flight.
   */
  cancel(): void
}

interface LandOptions {
  flight: FlyerFlight
  /** A decoded copy of the wall's image, see flightImage(). */
  image: HTMLImageElement | null
  /** Box the flyer lands in (its screen rect, transforms included). */
  target: HTMLElement
  /** The real poster: hidden during the flight, shown once it has landed. */
  poster: HTMLElement
  /** Called once the real poster has taken over (not when cancelled). */
  onLanded?: () => void
  duration?: number
}

/** Resolves once the real poster's image can be painted (or after a while). */
function whenReady(img: HTMLImageElement | null) {
  if (!img) return Promise.resolve()
  const loaded = img.complete
    ? Promise.resolve()
    : new Promise<void>((resolve) => {
        img.addEventListener('load', () => resolve(), { once: true })
        img.addEventListener('error', () => resolve(), { once: true })
      })
  const decoded = loaded.then(() =>
    img.naturalWidth ? img.decode().catch(() => {}) : undefined,
  )
  return Promise.race([
    decoded,
    new Promise<void>((resolve) => setTimeout(resolve, 2500)),
  ])
}

/**
 * Flies the clicked flyer from its tile on the wall to the poster's place:
 * a fixed stand-in image (the one the wall showed, so it's there on the first
 * frame) moves and grows on a spring, cropped like the tile at the start.
 * When it lands and the real poster has loaded, the poster takes over and
 * the stand-in goes. Transform and clip-path only.
 */
export function landFlight({
  flight,
  image,
  target,
  poster,
  onLanded,
  duration = 560,
}: LandOptions): Landing {
  const to = target.getBoundingClientRect()
  const from = flight.rect
  if (!to.width || !to.height || !from.w || !from.h) return { cancel() {} }

  // Cover the tile like the wall does: scale to fill it, crop the rest away.
  const s = Math.max(from.w / to.width, from.h / to.height)
  const tx = from.x + from.w / 2 - (to.left + (to.width * s) / 2)
  const ty = from.y + from.h / 2 - (to.top + (to.height * s) / 2)
  const ix = Math.max(0, (to.width - from.w / s) / 2)
  const iy = Math.max(0, (to.height - from.h / s) / 2)

  const overlay = document.createElement('div')
  overlay.setAttribute('aria-hidden', 'true')
  Object.assign(overlay.style, {
    position: 'fixed',
    left: `${to.left}px`,
    top: `${to.top}px`,
    width: `${to.width}px`,
    height: `${to.height}px`,
    // Over the page, under the header and the close button.
    zIndex: '25',
    pointerEvents: 'none',
    transformOrigin: '0 0',
    willChange: 'transform',
  })
  // The poster's own resting shadow fades in on the way, so the hand-off
  // matches.
  const card = poster.querySelector<HTMLElement>('[data-flyer-card]')
  const shadow = document.createElement('div')
  Object.assign(shadow.style, {
    position: 'absolute',
    inset: '0',
    boxShadow: card ? getComputedStyle(card).boxShadow : 'none',
    opacity: '0',
  })
  const clip = document.createElement('div')
  Object.assign(clip.style, { position: 'absolute', inset: '0' })
  const img = image ?? new Image()
  if (!img.src) img.src = flight.src
  img.alt = ''
  img.draggable = false
  Object.assign(img.style, {
    display: 'block',
    width: '100%',
    height: '100%',
    objectFit: 'cover',
    boxSizing: 'border-box',
    border: '1px solid rgb(var(--c-frame))',
    background: 'rgb(var(--c-surface))',
  })
  clip.append(img)
  overlay.append(shadow, clip)
  document.body.append(overlay)
  poster.style.opacity = '0'

  const timing = { duration, easing: springEasing(), fill: 'both' as const }
  const fly = overlay.animate(
    [
      { transform: `translate(${tx}px, ${ty}px) scale(${s})` },
      { transform: 'translate(0px, 0px) scale(1)' },
    ],
    timing,
  )
  const crop = clip.animate(
    [{ clipPath: `inset(${iy}px ${ix}px)` }, { clipPath: 'inset(0px 0px)' }],
    timing,
  )
  const lift = shadow.animate([{ opacity: 0 }, { opacity: 1 }], {
    duration,
    easing: 'ease-out',
    fill: 'both',
  })

  let done = false
  let raf = 0
  const cleanUp = () => {
    done = true
    cancelAnimationFrame(raf)
    overlay.remove()
    poster.style.opacity = ''
  }

  fly.finished
    .then(() => whenReady(poster.querySelector('img')))
    .then(() => {
      if (done) return
      // Show the poster under the stand-in, then drop the stand-in a frame
      // later: no blank frame in between.
      poster.style.opacity = ''
      lift.cancel()
      onLanded?.()
      raf = requestAnimationFrame(() => {
        raf = requestAnimationFrame(cleanUp)
      })
    })
    .catch(() => {
      // Cancelled.
    })

  return {
    cancel() {
      if (done) return
      for (const a of [fly, crop, lift]) a.cancel()
      cleanUp()
    },
  }
}
