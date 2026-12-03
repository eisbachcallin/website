import EventStage from '@/components/event/EventStage'
import EventTicket from '@/components/event/EventTicket'
import { readEventFacts } from '@/components/event/facts'
import { RenderMdx } from '@/components/RenderMDX'
import { getAllEvents, getEventBySlug } from '@/lib/events'
import clsx from 'clsx'
import { format, parseISO } from 'date-fns'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { readFile } from 'node:fs/promises'
import path from 'node:path'

type Props = { params: Promise<{ eventSlug: string }> }

// Every event is prerendered at build time; unknown slugs are a 404.
export const dynamicParams = false

export async function generateStaticParams() {
  return (await getAllEvents()).map((event) => ({ eventSlug: event.slug }))
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { eventSlug } = await params
  const event = await getEventBySlug(eventSlug)
  if (!event) {
    return {
      title: '404 - Event not found',
      description: 'The requested event could not be found.',
    }
  }
  return {
    title: event.mdxMeta.title,
    description: event.mdxMeta.description,
  }
}

/**
 * The calendar day from the MDX file (an ISO timestamp at UTC midnight),
 * whatever the server's time zone: 'Fri 12 Jun 2026'.
 */
function formatEventDate(date: string) {
  return format(parseISO(date.slice(0, 10)), 'EEE d MMM yyyy')
}

export default async function EventPostPage({ params }: Props) {
  const { eventSlug } = await params
  const events = await getAllEvents() // newest first
  const index = events.findIndex((e) => e.slug === eventSlug)
  if (index === -1) notFound()

  const event = events[index]
  const { title, description } = event.mdxMeta
  // Doors, price and venue move onto the ticket; the rest stays a write-up.
  const facts = readEventFacts(event.body, description)
  const number = events.length - index
  // Descriptions are usually just the address, which the ticket already shows.
  const descriptionIsVenue =
    facts.location && description.startsWith(facts.location.venueName)
  const size = await readImageSize(event.cover)

  return (
    <EventStage
      slug={event.slug}
      title={title}
      cover={event.cover}
      width={size.width}
      height={size.height}
      caption={formatEventDate(event.date)}
    >
      <header>
        <h1
          className={clsx(
            'text-balance font-display font-bold leading-[0.98] tracking-[-0.035em]',
            // Inter is wide: long titles step down so they stay at two lines.
            title.length > 40
              ? 'text-[1.875rem] lg:text-[2.125rem]'
              : 'text-[2.25rem] lg:text-[2.75rem]',
          )}
        >
          {title}
        </h1>
        {!descriptionIsVenue && (
          <p className='mt-2 text-sm leading-relaxed text-muted'>
            {description}
          </p>
        )}
      </header>

      <EventTicket
        slug={event.slug}
        title={title}
        date={event.date}
        number={number}
        total={events.length}
        doors={facts.doors}
        location={facts.location}
      />

      {facts.body ? (
        <RenderMdx source={facts.body} />
      ) : (
        <ArchiveNote oldest={number === 1} />
      )}
    </EventStage>
  )
}

/** Most events (37 of 55) are just a flyer: give those pages something to hold on to. */
function ArchiveNote({ oldest }: { oldest: boolean }) {
  return (
    <section className='mt-5 border-t border-ink/10 pt-4'>
      <h2 className='text-[13px] font-semibold text-muted'>
        {oldest ? 'The oldest flyer in the box' : 'Just the flyer for this one'}
      </h2>
      <p className='mt-1.5 text-sm leading-relaxed text-ink/85'>
        {oldest
          ? 'Eisbach Callin has been going since 2010, and this is the earliest poster that survived. '
          : 'No lineup or write-up survived from this night, only the poster. '}
        Click it for a closer look. If you were there, you know.
      </p>
      <p className='mt-4 text-balance font-display text-[1.625rem] font-bold leading-[0.98] tracking-[-0.03em] text-accent'>
        Don’t act like a clown, dance like one.
      </p>
    </section>
  )
}

/** Flyers are mostly DIN A (1:√2) but not all; read the real size so none get cropped. */
async function readImageSize(publicPath: string) {
  const dinA = { width: 1230, height: 1724 }
  try {
    const buf = await readFile(path.join(process.cwd(), 'public', publicPath))
    // PNG: width and height sit in the IHDR chunk.
    if (buf.readUInt32BE(0) === 0x89504e47) {
      return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) }
    }
    // JPEG: walk the segments up to the first start-of-frame marker.
    if (buf[0] === 0xff && buf[1] === 0xd8) {
      let i = 2
      while (i + 9 < buf.length && buf[i] === 0xff) {
        const marker = buf[i + 1]
        if (
          marker >= 0xc0 &&
          marker <= 0xcf &&
          ![0xc4, 0xc8, 0xcc].includes(marker)
        ) {
          return {
            height: buf.readUInt16BE(i + 5),
            width: buf.readUInt16BE(i + 7),
          }
        }
        i += 2 + buf.readUInt16BE(i + 2)
      }
    }
  } catch {
    // Missing or unreadable: fall back to DIN A.
  }
  return dinA
}
