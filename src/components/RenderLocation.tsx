import type { LocationInfo } from './event/facts'

/**
 * Venue with a map link. Shown on the event ticket; an MDX file can also place
 * it in its write-up: `<RenderLocation venueName='…' address='…' city='…' mapUrl='…' />`.
 */
export default function RenderLocation({
  venueName,
  address,
  city,
  mapUrl,
}: LocationInfo) {
  return (
    <div className='not-prose flex items-center justify-between gap-3'>
      <address className='min-w-0 not-italic'>
        <span className='block text-[15px] font-semibold leading-snug tracking-tight'>
          {venueName}
        </span>
        <span className='block text-xs leading-snug text-muted'>
          {[address, city].filter(Boolean).join(', ')}
        </span>
      </address>
      <a
        href={mapUrl}
        target='_blank'
        rel='noopener noreferrer'
        className='group inline-flex shrink-0 items-center gap-1 rounded-full border border-ink/15 px-3 py-1.5 text-xs font-medium transition-colors hover:bg-ink/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent'
      >
        Map
        <span
          aria-hidden
          className='text-accent transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:-translate-y-0.5 group-hover:translate-x-0.5'
        >
          ↗
        </span>
      </a>
    </div>
  )
}
