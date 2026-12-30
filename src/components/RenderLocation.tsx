import type { LocationInfo } from './event/facts'
import { ExternalArrow, pill, type } from './type/type'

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
        <span className={`block leading-snug ${type.meta}`}>
          {[address, city].filter(Boolean).join(', ')}
        </span>
      </address>
      <a
        href={mapUrl}
        target='_blank'
        rel='noopener noreferrer'
        className={pill({ size: 'sm' })}
      >
        Map
        <ExternalArrow />
      </a>
    </div>
  )
}
