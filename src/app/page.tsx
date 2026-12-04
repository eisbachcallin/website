import type { GalleryItem } from '@/components/gallery/engine'
import GalleryLoader from '@/components/gallery/GalleryLoader'
import { getAllEvents, getEventsSplit } from '@/lib/events'
import Image from 'next/image'
import Link from 'next/link'

// Re-check hourly which event is "next", so the centre poster rolls over
// without a redeploy.
export const revalidate = 3600

const INSTAGRAM = 'https://www.instagram.com/eisbachcallin/'

export default async function Home() {
  const events = await getAllEvents()
  const { futureEvents, pastEvents } = await getEventsSplit(new Date())
  // The next party in the middle; while none is announced, the latest one.
  const featured = futureEvents[0] ?? pastEvents[0]
  if (!featured) return null

  const items: GalleryItem[] = events.map((e) => ({
    kind: 'event',
    slug: e.slug,
    title: e.mdxMeta.title,
    href: `/${e.slug}`,
    date: e.date,
    cover: e.cover,
  }))
  items.push(
    {
      kind: 'about',
      slug: 'about',
      title: 'About us',
      href: '/about',
      image: '/about/group.jpg',
    },
    {
      kind: 'camp',
      slug: 'camp',
      title: 'Camp',
      href: '/camp',
      image: '/camp/2-02.png',
    },
  )
  if (futureEvents.length === 0) {
    items.push({
      kind: 'teaser',
      slug: 'whats-next',
      title: 'We’re cooking up the next one: follow along on Instagram',
      href: INSTAGRAM,
    })
  }
  const featuredIndex = items.findIndex((i) => i.slug === featured.slug)

  return (
    <div className='gallery-stage fixed inset-0 z-0 overflow-hidden bg-paper'>
      <h1 className='sr-only'>
        Eisbach Callin flyers: don’t act like a clown, dance like one
      </h1>

      {/* The centre poster, server-rendered: first paint, the size the gallery
          measures, and a working link before (or without) JavaScript. No
          frame, like the wall's; its resting shadow (renderer.ts REST and
          SHADE_*, at this size) sets a pale flyer off the paper. */}
      <div
        id='gallery-anchor'
        className='gallery-anchor shadow-[0_5px_9px_-3px_rgb(0_0_0/var(--rest-shade))] [--rest-shade:0.42] sm:shadow-[0_8px_15px_-5px_rgb(0_0_0/var(--rest-shade))] dark:[--rest-shade:0.75]'
        aria-hidden
      >
        <Link
          href={`/${featured.slug}`}
          tabIndex={-1}
          className='absolute inset-0'
        >
          <Image
            src={featured.cover}
            alt=''
            fill
            priority
            fetchPriority='high'
            sizes='(max-height: 500px) 28vh, (max-width: 640px) 50vw, (max-width: 1023px) 330px, 420px'
            className='object-cover'
          />
        </Link>
      </div>

      <GalleryLoader items={items} featured={featuredIndex} />

      {/* Without JavaScript there is no wall to explore: show the index instead. */}
      <noscript>
        <style>{`#gallery-index{position:absolute;inset:auto 0 0 0;width:auto;height:auto;max-height:40vh;margin:0;padding:1rem;overflow:auto;clip:auto;white-space:normal;background:rgb(var(--c-surface));border-top:1px solid rgb(var(--c-ink) / 0.1)}`}</style>
      </noscript>

      <nav id='gallery-index' aria-label='All events' className='sr-only'>
        <ul>
          {events.map((e) => (
            <li key={e.slug}>
              <Link href={`/${e.slug}`} data-slug={e.slug}>
                {e.mdxMeta.title}, {e.date.slice(0, 10)}
              </Link>
            </li>
          ))}
          <li>
            <Link href='/about' data-slug='about'>
              About us
            </Link>
          </li>
          <li>
            <Link href='/camp' data-slug='camp'>
              Camp
            </Link>
          </li>
        </ul>
      </nav>
    </div>
  )
}
