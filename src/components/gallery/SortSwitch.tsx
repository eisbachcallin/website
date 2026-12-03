'use client'

import clsx from 'clsx'
import { usePathname, useRouter } from 'next/navigation'
import { setGalleryView, useGalleryView, type GalleryView } from './viewStore'

const OPTIONS: { value: GalleryView; label: string }[] = [
  { value: 'grid', label: 'Shuffle' },
  { value: 'row', label: 'By date' },
]

/**
 * Shuffle / By date. On the homepage it rearranges the wall; anywhere else it
 * takes you to the wall in that order (so the header looks the same everywhere).
 * Off the homepage the thumb is a quiet raised chip rather than solid ink, so
 * the page you're on stays the only filled pill in the header.
 */
export default function SortSwitch({ className }: { className?: string }) {
  const view = useGalleryView()
  const pathname = usePathname()
  const router = useRouter()
  const home = pathname === '/'

  const choose = (next: GalleryView) => {
    setGalleryView(next)
    if (!home) router.push(next === 'row' ? '/?view=date' : '/')
  }

  return (
    <div
      role='group'
      aria-label='Sort flyers'
      data-gallery-ui
      className={clsx(
        'relative grid grid-cols-2 rounded-full bg-ink/[0.06] p-0.5',
        className,
      )}
    >
      <span
        aria-hidden
        className={clsx(
          'absolute inset-y-0.5 left-0.5 w-[calc(50%-0.125rem)] rounded-full transition-[transform,background-color,box-shadow] duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)]',
          home ? 'bg-ink' : 'bg-surface shadow-sm ring-1 ring-ink/10',
          view === 'row' && 'translate-x-full',
        )}
      />
      {OPTIONS.map((o) => (
        <button
          key={o.value}
          type='button'
          aria-pressed={home ? view === o.value : undefined}
          onClick={() => choose(o.value)}
          className={clsx(
            'relative min-h-8 cursor-pointer whitespace-nowrap rounded-full px-3 text-[13px] font-medium transition-colors duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
            home && view === o.value
              ? 'text-paper'
              : 'text-ink hover:text-accent',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
