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
    'font-display font-bold leading-none text-ink',
    big ? 'text-[1.625rem] tracking-[-0.03em]' : 'text-xl tracking-[-0.02em]',
  )
  const labelEl = label && !resident && (
    <span className='text-xs font-medium text-muted'>{label}</span>
  )

  return (
    <li className='flex flex-wrap items-baseline gap-x-2 gap-y-0.5'>
      {resident ? (
        // Residents link to their bio on the about page.
        <Link
          href={`/about#${encodeURIComponent(resident.name)}`}
          className='group inline-flex flex-wrap items-baseline gap-x-2 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent'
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
              // An 8% tint keeps the blue text at 4.5:1 on the light paper.
              'inline-flex -translate-y-0.5 rotate-[-3deg] rounded-full bg-accent/[0.08] px-2 py-px text-[11px] font-semibold text-accent transition',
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
            'group rounded-md transition-colors hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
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
 * A lineup, set big and bold like on a flyer, the names running on in
 * lines. Single names (the VJ, the MC) come a size smaller.
 * `<RenderArtists artists={[{ name: 'Miso' }, { name: 'X', label: 'Crew', href: '…' }]} />`
 */
export default function RenderArtists({ artists }: { artists: ArtistProps[] }) {
  const big = artists.length > 1
  return (
    <ul
      className={clsx(
        'not-prose',
        big && 'flex flex-wrap items-baseline gap-x-5 gap-y-2',
      )}
    >
      {artists.map((artist, index) => (
        <Artist key={index} {...artist} big={big} />
      ))}
    </ul>
  )
}
