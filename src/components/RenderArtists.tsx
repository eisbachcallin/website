import residents from '@/config/residents'
import clsx from 'clsx'
import Link from 'next/link'

interface ArtistProps {
  name: string
  label?: string
  href?: string
}

/** Older flyers billed some residents under other names. */
const ALIASES: Record<string, string> = {
  Dubzlinger: 'Dubz.you',
  Turdbaby: 'Dubz.you',
  'Dubz aka Turdbaby': 'Dubz.you',
  'Irie Treasure': 'MC Treasure Irie',
}

/** Case doesn't matter: a lineup written 'MISO' is still Miso. */
const findResident = (name: string) => {
  const canonical = (ALIASES[name] ?? name).toLowerCase()
  return residents.find((resident) => resident.name.toLowerCase() === canonical)
}

const BOUNCY = 'duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)]'

function Artist({
  name,
  label,
  href,
  big,
}: ArtistProps & {
  big: boolean
}) {
  const resident = findResident(name)
  const nameClass = clsx(
    'font-condensed font-bold leading-[0.95] tracking-[-0.025em] text-ink',
    big ? 'text-[2.5rem] sm:text-6xl' : 'text-3xl sm:text-4xl',
  )
  const labelEl = label && !resident && (
    <span className='text-sm font-medium text-muted'>{label}</span>
  )

  return (
    <li className='flex flex-wrap items-baseline gap-x-3 gap-y-1'>
      {resident ? (
        // Residents link to their bio on the about page.
        <Link
          href={`/about#${encodeURIComponent(resident.name)}`}
          className='group inline-flex flex-wrap items-center gap-x-3 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent'
        >
          <span
            className={clsx(
              nameClass,
              'transition-colors group-hover:text-accent',
            )}
          >
            {/* Old billing names stay as printed; a mere case slip shows the real spelling. */}
            {resident.name.toLowerCase() === name.toLowerCase()
              ? resident.name
              : name}
          </span>
          <span
            className={clsx(
              'inline-flex rotate-[-3deg] rounded-full bg-accent/10 px-2.5 py-0.5 text-sm font-semibold text-accent transition',
              BOUNCY,
              'group-hover:rotate-[4deg] group-hover:scale-105 group-hover:bg-accent group-hover:text-on-accent motion-reduce:transition-none',
            )}
          >
            Resident
          </span>
        </Link>
      ) : href ? (
        <a
          href={href}
          target='_blank'
          rel='noopener noreferrer'
          className={clsx(
            nameClass,
            'group rounded-lg transition-colors hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
          )}
        >
          {name}
          <span
            aria-hidden
            className={clsx(
              'ml-1 inline-block align-top text-[0.5em] leading-none text-accent transition-transform',
              BOUNCY,
              'group-hover:-translate-y-1 group-hover:translate-x-1 motion-reduce:transition-none',
            )}
          >
            ↗
          </span>
        </a>
      ) : (
        <span className={nameClass}>{name}</span>
      )}
      {labelEl}
    </li>
  )
}

/**
 * A lineup, set big like on a flyer. Single names (the VJ, the MC) come a
 * size smaller. `<RenderArtists artists={[{ name: 'Miso' }, { name: 'X', label: 'Crew', href: '…' }]} />`
 */
export default function RenderArtists({ artists }: { artists: ArtistProps[] }) {
  const big = artists.length > 1
  return (
    <ul className={clsx('not-prose', big ? 'space-y-2 sm:space-y-2.5' : '')}>
      {artists.map((artist, index) => (
        <Artist key={index} {...artist} big={big} />
      ))}
    </ul>
  )
}
