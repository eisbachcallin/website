import EventStage from '@/components/event/EventStage'
import EventTicket from '@/components/event/EventTicket'
import { readEventFacts } from '@/components/event/facts'
import { RenderMdx } from '@/components/RenderMDX'
import { Body, PageHeader, Section, Tagline } from '@/components/type/type'
import { getAllEvents, getEventBySlug } from '@/lib/events'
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
  const back = event.back
    ? { src: event.back, ...(await readImageSize(event.back)) }
    : undefined

  return (
    <EventStage
      slug={event.slug}
      title={title}
      cover={event.cover}
      width={size.width}
      height={size.height}
      back={back}
      caption={formatEventDate(event.date)}
    >
      {/* No eyebrow: the ticket right under the title carries the date. */}
      <PageHeader title={title}>
        {!descriptionIsVenue && (
          <Body muted className='mt-2'>
            {description}
          </Body>
        )}
      </PageHeader>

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
        <ArchiveNote oldest={number === 1} twoSided={!!back} />
      )}
    </EventStage>
  )
}

/** In place of a write-up: most events are just a flyer. */
function ArchiveNote({
  oldest,
  twoSided,
}: {
  oldest: boolean
  twoSided: boolean
}) {
  return (
    <Section
      label={
        oldest ? 'The oldest flyer in the box' : 'Just the flyer for this one'
      }
    >
      <Body>
        {oldest
          ? 'Eisbach Callin has been going since 2010, and this is the earliest poster that survived. '
          : twoSided
            ? 'No lineup or write-up survived from this night, only the flyer, printed on both sides. '
            : 'No lineup or write-up survived from this night, only the poster. '}
        Click it for a closer look. If you were there, you know.
      </Body>
      <Tagline className='pt-1.5'>
        Don’t act like a clown, dance like one.
      </Tagline>
    </Section>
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
