import clsx from 'clsx'
import { format, parseISO } from 'date-fns'
import Image from 'next/image'
import Link from 'next/link'
import UpcomingSticker from './UpcomingSticker'

/**
 * Formats an event date (an ISO timestamp at UTC midnight) as the calendar day
 * from the MDX file, whatever the server's time zone.
 */
export function formatEventDate(date: string, pattern = 'EEE d MMM yyyy') {
  return format(parseISO(date.slice(0, 10)), pattern)
}

interface EventHeroProps {
  title: string
  description: string
  /** ISO timestamp, see src/lib/events.ts */
  date: string
  cover: string
  coverSize: { width: number; height: number }
  /** The write-up under the title. */
  children: React.ReactNode
}

/**
 * The flyer next to the event's intro. From lg up the flyer sits sticky on the left;
 * on phones it comes first, full width.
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
    <article className='grid gap-8 sm:gap-10 lg:grid-cols-[auto_minmax(0,1fr)] lg:gap-x-12 xl:gap-x-20'>
      <div className='lg:sticky lg:top-28 lg:self-start'>
        <Image
          preload
          src={cover}
          width={coverSize.width}
          height={coverSize.height}
          alt={`Flyer: ${title}`}
          sizes='(min-width: 1360px) 544px, (min-width: 1024px) 40vw, (min-width: 640px) 416px, calc(100vw - 32px)'
          className='h-auto w-full max-w-[26rem] border border-frame lg:w-[min(40vw,34rem,calc((100dvh_-_8rem)/1.4142))] lg:max-w-none'
        />
      </div>

      <div className='min-w-0 max-w-2xl'>
        <header>
          <Link
            href='/'
            className='group -ml-1 inline-flex items-center gap-1.5 rounded-full px-1 text-sm font-medium text-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent'
          >
            <span
              aria-hidden
              className='transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:-translate-x-1'
            >
              ←
            </span>
            All flyers
          </Link>

          <div className='mt-6 flex flex-wrap items-center gap-3 lg:mt-8'>
            <time
              dateTime={date.slice(0, 10)}
              className='rounded-full border border-ink/15 px-3 py-1 font-mono text-sm tabular-nums'
            >
              {formatEventDate(date)}
            </time>
            <UpcomingSticker date={date} />
          </div>

          <h1
            className={clsx(
              'font-condensed mt-5 text-balance text-5xl font-bold leading-[0.95] tracking-[-0.03em]',
              title.length > 40 ? 'sm:text-6xl' : 'sm:text-7xl',
            )}
          >
            {title}
          </h1>
          <p className='mt-4 text-base leading-relaxed text-muted sm:text-lg'>
            {description}
          </p>
        </header>

        {children}
      </div>
    </article>
  )
}
