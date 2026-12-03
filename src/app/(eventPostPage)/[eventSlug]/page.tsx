import EventHero from '@/components/EventHero'
import EventTicket from '@/components/event/EventTicket'
import { readEventFacts } from '@/components/event/facts'
import Page from '@/components/layout/Page'
import { RenderMdx } from '@/components/RenderMDX'
import { getAllEvents, getEventBySlug } from '@/lib/events'
import type { Metadata } from 'next'
import Link from 'next/link'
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

  return (
    <Page>
      <EventHero
        title={title}
        description={descriptionIsVenue ? undefined : description}
        date={event.date}
        cover={event.cover}
        coverSize={await readImageSize(event.cover)}
      >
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
      </EventHero>
    </Page>
  )
}

/** Most events (37 of 55) are just a flyer: give those pages something to hold on to. */
function ArchiveNote({ oldest }: { oldest: boolean }) {
  return (
    <section className='relative mt-10 rounded-3xl border border-ink/10 bg-surface p-6 sm:p-8'>
      <h2 className='text-2xl font-semibold tracking-tight sm:text-3xl'>
        {oldest ? 'The oldest flyer in the box' : 'Just the flyer for this one'}
      </h2>
      <p className='mt-3 text-base leading-relaxed text-ink/85 sm:text-lg'>
        {oldest
          ? 'Eisbach Callin has been going since 2010, and this is the earliest poster that survived. '
          : 'No lineup or write-up survived from this night, only the poster. '}
        Zoom in for a closer look. If you were there, you know.
      </p>
      <p className='font-condensed mt-6 text-balance text-4xl font-bold leading-[0.95] tracking-[-0.02em] text-accent sm:text-5xl'>
        Don’t act like a clown, dance like one.
      </p>
      <div className='mt-8 flex flex-wrap gap-3'>
        <Link
          href='/'
          className='inline-flex items-center gap-2 rounded-full bg-ink px-5 py-2.5 font-medium text-paper transition duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-0.5 hover:-rotate-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent motion-reduce:transition-none'
        >
          Browse all flyers
        </Link>
        <Link
          href='/about'
          className='rounded-full border border-ink/15 px-5 py-2.5 font-medium transition-colors hover:bg-ink/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent'
        >
          Meet the residents
        </Link>
      </div>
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
