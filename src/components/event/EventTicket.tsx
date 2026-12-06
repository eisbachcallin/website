import RenderDoors from '@/components/RenderDoors'
import RenderLocation from '@/components/RenderLocation'
import UpcomingSticker from '@/components/UpcomingSticker'
import { format, parseISO } from 'date-fns'
import type { CSSProperties } from 'react'
import type { DoorsInfo, LocationInfo } from './facts'
import TicketActions from './TicketActions'

// Two half-circle bites where the stub tears off, top and bottom.
const notch = (y: string) =>
  `radial-gradient(circle 8px at calc(var(--stub) - 1px) ${y}, #0000 96%, #000 100%)`
const TICKET_SHAPE: CSSProperties = {
  maskImage: `${notch('0')}, ${notch('100%')}`,
  maskSize: '100% 51%',
  maskPosition: 'top, bottom',
  maskRepeat: 'no-repeat',
  WebkitMaskImage: `${notch('0')}, ${notch('100%')}`,
  WebkitMaskSize: '100% 51%',
  WebkitMaskPosition: 'top, bottom',
  WebkitMaskRepeat: 'no-repeat',
}

interface EventTicketProps {
  slug: string
  title: string
  /** ISO timestamp at UTC midnight, see src/lib/events.ts */
  date: string
  /** Place in the archive, oldest flyer = 1. */
  number: number
  total: number
  doors?: DoorsInfo
  location?: LocationInfo
}

/**
 * The party's facts as a ticket: a date stub (with the "Next up" sticker
 * slapped on), doors and entry, the venue. Upcoming parties get
 * "Add to calendar" and "Share" underneath.
 */
export default function EventTicket({
  slug,
  title,
  date,
  number,
  total,
  doors,
  location,
}: EventTicketProps) {
  const day = parseISO(date.slice(0, 10))

  return (
    <div className='mt-5'>
      <div className='relative drop-shadow-[0_14px_22px_rgb(0_0_0/0.07)] dark:drop-shadow-[0_14px_28px_rgb(0_0_0/0.55)]'>
        <div
          style={TICKET_SHAPE}
          className='flex overflow-hidden rounded-2xl border border-ink/10 bg-surface [--stub:4.75rem]'
        >
          <div className='flex w-[var(--stub)] shrink-0 flex-col items-center justify-between gap-2 border-r-2 border-dashed border-on-accent/40 bg-accent px-1.5 py-3 text-center text-on-accent'>
            <time dateTime={date.slice(0, 10)} className='block'>
              <span className='block text-xs font-semibold'>
                {format(day, 'EEE')}
              </span>
              <span className='mt-0.5 block font-mono text-[2.125rem] font-semibold tabular-nums leading-none tracking-[-0.06em]'>
                {format(day, 'd')}
              </span>
              <span className='mt-1 block font-mono text-xs tabular-nums'>
                {format(day, 'MMM yyyy')}
              </span>
            </time>
            <span
              // 90%: the least that keeps 4.5:1 on the accent in both themes.
              className='font-mono text-[11px] tabular-nums opacity-90'
              title={`Flyer ${number} of ${total} in the archive`}
            >
              No.&nbsp;{number}
            </span>
          </div>

          <div className='min-w-0 flex-1 divide-y-2 divide-dashed divide-ink/10 px-4 py-3'>
            <div className='pb-2.5'>
              {doors ? (
                <RenderDoors {...doors} />
              ) : (
                <p className='py-1 text-[13px] leading-snug text-muted'>
                  Door times and prices got lost in the fog machine.
                </p>
              )}
            </div>
            {location && (
              <div className='pt-2.5'>
                <RenderLocation {...location} />
              </div>
            )}
          </div>
        </div>
        <UpcomingSticker date={date} className='absolute -right-2 -top-3' />
      </div>

      <TicketActions
        event={{ slug, date, title, doors, location }}
        shareText={`${format(day, 'EEE d MMM yyyy')}${location ? ` at ${location.venueName}` : ''}`}
      />
    </div>
  )
}
