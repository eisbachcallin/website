import EventHero, { formatEventDate } from '@/components/EventHero'
import Page from '@/components/layout/Page'
import { RenderMdx } from '@/components/RenderMDX'
import { getAllEvents, getEventBySlug, type Event } from '@/lib/events'
import type { Metadata } from 'next'
import Image from 'next/image'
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
  const newer = events[index - 1]
  const older = events[index + 1]
  const hasBody = event.body.trim().length > 0

  return (
    <Page>
      <EventHero
        title={event.mdxMeta.title}
        description={event.mdxMeta.description}
        date={event.date}
        cover={event.cover}
        coverSize={await readImageSize(event.cover)}
      >
        {hasBody ? <RenderMdx source={event.body} /> : <ArchiveNote />}
      </EventHero>

      <FlyerNav
        newer={newer}
        older={older}
        position={events.length - index}
        total={events.length}
      />
    </Page>
  )
}

/** Most events (37 of 55) are just a flyer: give those pages something to hold on to. */
function ArchiveNote() {
  return (
    <section className='mt-10 rounded-3xl border border-ink/10 bg-surface p-6 sm:p-8'>
      <h2 className='text-2xl font-semibold tracking-tight sm:text-3xl'>
        Just the flyer for this one
      </h2>
      <p className='mt-3 text-base leading-relaxed text-ink/85 sm:text-lg'>
        No lineup or write-up survived from this night, only the poster. If you
        were there, you know.
      </p>
      <p className='font-condensed mt-6 text-3xl font-bold leading-[0.95] tracking-[-0.02em] text-accent sm:text-4xl'>
        Don’t act like a clown, dance like one.
      </p>
      <div className='mt-8 flex flex-wrap gap-3'>
        <Link
          href='/'
          className='inline-flex items-center gap-2 rounded-full bg-ink px-5 py-2.5 font-medium text-paper transition hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent'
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

/** Older ← → newer, by date, so people can hop from party to party. */
function FlyerNav({
  newer,
  older,
  position,
  total,
}: {
  newer?: Event
  older?: Event
  position: number
  total: number
}) {
  return (
    <nav
      aria-labelledby='flyer-nav'
      className='mt-20 border-t border-ink/10 pt-8 sm:mt-28'
    >
      <div className='mb-6 flex items-baseline justify-between gap-4'>
        <h2
          id='flyer-nav'
          className='text-2xl font-semibold tracking-tight sm:text-3xl'
        >
          Hop to another party
        </h2>
        <p className='shrink-0 font-mono text-sm tabular-nums text-muted'>
          <span className='sr-only'>Flyer </span>
          {position}
          <span aria-hidden> / </span>
          <span className='sr-only'> of </span>
          {total}
        </p>
      </div>
      <div className='grid gap-3 sm:grid-cols-2 sm:gap-4'>
        {older ? (
          <NeighbourCard event={older} direction='older' />
        ) : (
          <EdgeNote>
            That’s the oldest flyer we’ve got. It all started here.
          </EdgeNote>
        )}
        {newer ? (
          <NeighbourCard event={newer} direction='newer' />
        ) : (
          <EdgeNote>That’s the newest flyer. More soon.</EdgeNote>
        )}
      </div>
    </nav>
  )
}

function NeighbourCard({
  event,
  direction,
}: {
  event: Event
  direction: 'older' | 'newer'
}) {
  const isNewer = direction === 'newer'
  return (
    <Link
      href={`/${event.slug}`}
      rel={isNewer ? 'next' : 'prev'}
      className={`group flex items-center gap-4 rounded-3xl border border-ink/10 bg-surface p-3 transition hover:-translate-y-0.5 hover:border-ink/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:p-4 ${
        isNewer ? 'sm:flex-row-reverse sm:text-right' : ''
      }`}
    >
      <Image
        src={event.cover}
        alt=''
        width={160}
        height={226}
        sizes='(min-width: 640px) 80px, 64px'
        className={`aspect-din w-16 shrink-0 border border-frame object-cover transition-transform duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:scale-105 motion-reduce:transition-none sm:w-20 ${
          isNewer ? 'group-hover:rotate-3' : 'group-hover:-rotate-3'
        }`}
      />
      <div className='min-w-0 flex-1'>
        <p
          className={`flex items-center gap-1.5 text-sm font-medium text-muted ${
            isNewer ? 'sm:justify-end' : ''
          }`}
        >
          <span
            aria-hidden
            className={`text-accent transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${
              isNewer
                ? 'order-last group-hover:translate-x-1'
                : 'group-hover:-translate-x-1'
            }`}
          >
            {isNewer ? '→' : '←'}
          </span>
          {isNewer ? 'Newer' : 'Older'}
        </p>
        <p className='mt-1 line-clamp-2 text-lg font-semibold leading-snug tracking-tight'>
          {event.mdxMeta.title}
        </p>
        <time
          dateTime={event.date.slice(0, 10)}
          className='mt-1 block font-mono text-sm tabular-nums text-muted'
        >
          {formatEventDate(event.date, 'd MMM yyyy')}
        </time>
      </div>
    </Link>
  )
}

function EdgeNote({ children }: { children: React.ReactNode }) {
  return (
    <p className='hidden items-center justify-center rounded-3xl border border-dashed border-ink/15 p-6 text-center text-sm text-muted sm:flex'>
      {children}
    </p>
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
