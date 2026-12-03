import React from 'react'
import residents from '@/config/residents'
import Link from 'next/link'

interface ArtistProps {
  name: string
  label?: string
  href?: string
}

const Artist: React.FC<ArtistProps> = ({ name, label, href }) => {
  const isResident = residents.some((resident) => resident.name === name)
  const nameClass = 'text-lg font-semibold tracking-tight sm:text-xl'

  return (
    <li className='flex items-center justify-between gap-4 py-3'>
      <div className='flex min-w-0 flex-wrap items-baseline gap-x-2.5 gap-y-0.5'>
        {href && !isResident ? (
          <a
            href={href}
            target='_blank'
            rel='noopener noreferrer'
            className={`${nameClass} underline decoration-accent/40 decoration-wavy underline-offset-4 transition-colors hover:decoration-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent`}
          >
            {name}
            {/* inline-block keeps the wavy underline off the arrow */}
            <span aria-hidden className='ml-1 inline-block text-accent'>
              ↗
            </span>
          </a>
        ) : (
          <span className={nameClass}>{name}</span>
        )}
        {label && !isResident && (
          <span className='text-sm text-muted'>{label}</span>
        )}
      </div>
      {isResident && (
        <Link
          href={`/about#${encodeURIComponent(name)}`}
          aria-label={`Resident: read ${name}’s bio`}
          className='shrink-0 rounded-full bg-accent/[0.06] px-2.5 py-0.5 text-sm font-medium text-accent transition duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-rotate-3 hover:bg-accent hover:text-on-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent'
        >
          Resident
        </Link>
      )}
    </li>
  )
}

interface RenderArtistsProps {
  artists: ArtistProps[]
}

const RenderArtists: React.FC<RenderArtistsProps> = ({ artists }) => {
  return (
    <ul className='not-prose -my-3 divide-y divide-ink/10'>
      {artists.map((artist, index) => (
        <Artist key={index} {...artist} />
      ))}
    </ul>
  )
}

export default RenderArtists
