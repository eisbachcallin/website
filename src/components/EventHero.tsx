import clsx from 'clsx'
import { format, parseISO } from 'date-fns'
import Link from 'next/link'
import FlyerGlow from './event/FlyerGlow'
import InteractiveFlyer from './event/InteractiveFlyer'

/**
 * Formats an event date (an ISO timestamp at UTC midnight) as the calendar day
 * from the MDX file, whatever the server's time zone.
 */
export function formatEventDate(date: string, pattern = 'EEE d MMM yyyy') {
  return format(parseISO(date.slice(0, 10)), pattern)
}

interface EventHeroProps {
  title: string
  /** Shown under the title. Left out when the ticket already says it. */
  description?: string
  /** ISO timestamp, see src/lib/events.ts */
  date: string
  cover: string
  coverSize: { width: number; height: number }
  /** Everything under the title: the ticket, the write-up. */
  children: React.ReactNode
}

/**
 * The flyer next to the event's details, with its colours glowing behind the
 * page. From lg up the flyer sits sticky on the left; on phones it comes
 * first, full width.
 */
export default function EventHero({
  title,
  description,
  date,
  cover,
  coverSize,
  children,
}: EventHeroProps) {
  return (
    <article className='grid gap-6 sm:gap-8 lg:grid-cols-[auto_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:gap-x-12 lg:gap-y-8 xl:gap-x-20'>
      <FlyerGlow src={cover} />

      <Link
        href='/'
        className='group -ml-1 inline-flex items-center gap-1.5 justify-self-start rounded-full px-1 text-sm font-medium text-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent lg:col-start-2 lg:row-start-1'
      >
        <span
          aria-hidden
          className='transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:-translate-x-1'
        >
          ←
        </span>
        All flyers
      </Link>

      <div className='lg:sticky lg:top-28 lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:self-start'>
        <InteractiveFlyer
          src={cover}
          width={coverSize.width}
          height={coverSize.height}
          title={title}
          caption={formatEventDate(date)}
        />
      </div>

      <div className='min-w-0 max-w-2xl lg:col-start-2 lg:row-start-2'>
        <header>
          <h1
            className={clsx(
              'font-condensed text-balance text-5xl font-bold leading-[0.95] tracking-[-0.03em]',
              title.length > 40 ? 'sm:text-6xl' : 'sm:text-7xl',
            )}
          >
            {title}
          </h1>
          {description && (
            <p className='mt-4 text-base leading-relaxed text-muted sm:text-lg'>
              {description}
            </p>
          )}
        </header>

        {children}
      </div>
    </article>
  )
}
