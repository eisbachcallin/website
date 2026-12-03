import React from 'react'

interface LocationProps {
  venueName: string
  address: string
  city: string
  mapUrl: string
}

const RenderLocation: React.FC<LocationProps> = ({
  venueName,
  address,
  city,
  mapUrl,
}) => {
  return (
    <div className='not-prose flex flex-wrap items-center justify-between gap-x-6 gap-y-4'>
      <address className='not-italic'>
        <span className='block text-xl font-semibold tracking-tight'>
          {venueName}
        </span>
        <span className='mt-0.5 block text-base text-muted'>
          {address}, {city}
        </span>
      </address>
      <a
        href={mapUrl}
        target='_blank'
        rel='noopener noreferrer'
        className='group inline-flex items-center gap-1.5 rounded-full border border-ink/15 px-4 py-2 text-sm font-medium transition-colors hover:bg-ink/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent'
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

export default RenderLocation
