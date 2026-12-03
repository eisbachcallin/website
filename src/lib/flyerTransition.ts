/**
 * Hand-off between the flyer wall and an event page: the wall reports where
 * the clicked flyer was on screen, the event page flies it from there to its
 * place on the page (src/components/event/landFlight.ts).
 *
 * Lives in plain module state, so it only works for client-side navigations
 * in the same tab, which is exactly when the flyer can be seen moving.
 *
 *   // on the wall, right before router.push(`/${slug}`)
 *   launchFlight({ slug, src, rect: { x, y, w, h }, at: performance.now() })
 *
 *   // on the event page
 *   const flight = takeFlight(slug) // null: direct visit, reload, too slow
 */

export interface FlyerFlight {
  /** Event slug, i.e. the page it flies to ('2026-06-12'). */
  slug: string
  /** The flyer image the wall was showing (any URL the browser has cached). */
  src: string
  /** Where the tile was on screen when it was clicked, viewport CSS px. */
  rect: { x: number; y: number; w: number; h: number }
  /** performance.now() at the click. */
  at: number
}

/** A flight older than this is stale: the page took too long, skip the flying. */
const MAX_AGE = 1500
/**
 * The page may render more than once before it shows (Strict Mode, an
 * interrupted transition), so a taken flight stays readable for a moment.
 */
const RETAKE_MS = 400

let pending: FlyerFlight | null = null
let taken: { flight: FlyerFlight; until: number } | null = null
const images = new WeakMap<FlyerFlight, HTMLImageElement>()
/** Slug of the last flight launched in this tab: we came from the wall. */
let launchedTo: string | null = null

export function launchFlight(f: FlyerFlight): void {
  pending = f
  taken = null
  launchedTo = f.slug
  if (typeof window === 'undefined') return
  // Decode the stand-in now, while the next page loads, so it can be shown
  // on the very first frame.
  const img = new Image()
  img.decoding = 'async'
  img.src = f.src
  img.decode?.().catch(() => {})
  images.set(f, img)
}

export function takeFlight(slug: string): FlyerFlight | null {
  const now = performance.now()
  if (taken && taken.flight.slug === slug && now < taken.until) {
    return taken.flight
  }
  const f = pending
  if (!f || f.slug !== slug) return null
  pending = null
  if (now - f.at > MAX_AGE) return null
  taken = { flight: f, until: now + RETAKE_MS }
  return f
}

/** The already-decoded image for a flight, if launchFlight made one. */
export function flightImage(f: FlyerFlight): HTMLImageElement | null {
  return images.get(f) ?? null
}

type NavigationLike = {
  currentEntry?: { index: number } | null
  entries?: () => { url: string | null }[]
}

/**
 * Is the entry before this one in the tab's history the flyer wall? Then
 * going back (rather than opening '/' anew) lands where the visitor was.
 */
export function cameFromWall(): boolean {
  if (typeof window === 'undefined') return false
  try {
    const nav = (window as { navigation?: NavigationLike }).navigation
    if (nav?.currentEntry && nav.entries) {
      const index = nav.currentEntry.index
      const previous = index > 0 ? nav.entries()[index - 1] : undefined
      return !!previous?.url && new URL(previous.url).pathname === '/'
    }
  } catch {}
  // No Navigation API: trust the wall's own hand-off, then the referrer.
  if (history.length < 2) return false
  if (launchedTo && location.pathname === `/${launchedTo}`) return true
  try {
    const ref = new URL(document.referrer)
    return ref.origin === location.origin && ref.pathname === '/'
  } catch {
    return false
  }
}

if (process.env.NODE_ENV === 'development' && typeof window !== 'undefined') {
  ;(window as { __ecLaunchFlight?: typeof launchFlight }).__ecLaunchFlight =
    launchFlight
}
