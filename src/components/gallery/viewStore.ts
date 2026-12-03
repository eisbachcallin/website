import { useSyncExternalStore } from 'react'

/**
 * Which way the flyer wall is laid out, shared between the header switch and
 * the gallery. Lives outside React so the header (rendered on every page) and
 * the gallery (mounted only on the homepage, in the browser) stay in sync.
 */
export type GalleryView = 'grid' | 'row'

/** sessionStorage key of the gallery's saved state (see Gallery.tsx). */
export const GALLERY_STORAGE_KEY = 'ebc:gallery:v3'

let view: GalleryView | null = null
const listeners = new Set<() => void>()

/** First read in the browser: the URL (?view=date) wins, then this session's last view. */
function initial(): GalleryView {
  try {
    const param = new URLSearchParams(location.search).get('view')
    if (param === 'date') return 'row'
    if (param === 'shuffle') return 'grid'
    const saved = JSON.parse(
      sessionStorage.getItem(GALLERY_STORAGE_KEY) ?? 'null',
    )
    if (saved?.snapshot?.mode === 'row') return 'row'
  } catch {}
  return 'grid'
}

export function getGalleryView(): GalleryView {
  if (view === null) view = typeof window === 'undefined' ? 'grid' : initial()
  return view
}

export function setGalleryView(next: GalleryView) {
  if (next === getGalleryView()) return
  view = next
  listeners.forEach((l) => l())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useGalleryView(): GalleryView {
  return useSyncExternalStore(subscribe, getGalleryView, () => 'grid')
}
