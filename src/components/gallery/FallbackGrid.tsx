'use client'

import clsx from 'clsx'
import Image from 'next/image'
import Link from 'next/link'
import { useMemo } from 'react'
import { campFont } from './campFont'
import type { GalleryItem, GalleryMode } from './engine'
import { galleryOrder } from './math'

/** Plain scrolling grid for browsers without WebGL2. */
export default function FallbackGrid({
  items,
  featured,
  seed,
  mode,
  children,
}: {
  items: GalleryItem[]
  featured: number
  seed: number
  mode: GalleryMode
  children?: React.ReactNode
}) {
  const ordered = useMemo(() => {
    if (mode === 'row') {
      // Newest first, flyers only.
      return items
        .filter((i) => i.kind === 'event' && i.date)
        .sort((a, b) => b.date!.localeCompare(a.date!))
    }
    const specials = items
      .map((it, i) => (it.kind === 'event' ? -1 : i))
      .filter((i) => i >= 0)
    return galleryOrder(
      items.length,
      featured,
      seed,
      new Map(specials.map((i) => [i, 1])),
    ).map((i) => items[i])
  }, [items, featured, seed, mode])

  return (
    <div
      data-gallery-fallback
      className='absolute inset-0 overflow-auto bg-paper'
    >
      <div className='mx-auto grid max-w-7xl grid-cols-2 gap-3 px-3 pb-36 pt-24 sm:grid-cols-3 sm:gap-4 sm:px-6 lg:grid-cols-5'>
        {ordered.map((item, i) => (
          <Link
            key={item.slug}
            href={item.href}
            {...(item.href.startsWith('http')
              ? { target: '_blank', rel: 'noopener noreferrer' }
              : {})}
            className={clsx(
              // No frame: the wall's resting shadow (renderer.ts) at this
              // size sets a pale flyer off the paper.
              'group relative block aspect-din overflow-hidden shadow-[0_6px_10px_-3px_rgb(0_0_0/var(--rest-shade))] transition-transform duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)] [--rest-shade:0.42] hover:-rotate-1 hover:scale-[1.02] dark:[--rest-shade:0.75]',
              item.kind === 'teaser' && 'bg-accent text-on-accent',
            )}
          >
            {(item.cover || item.image) && (
              <Image
                src={(item.cover || item.image)!}
                alt={item.kind === 'event' ? item.title : ''}
                fill
                priority={i < 4}
                sizes='(min-width: 1024px) 20vw, (min-width: 640px) 33vw, 50vw'
                className='object-cover'
              />
            )}
            {item.kind !== 'event' && (
              <span className='absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 bg-gradient-to-t from-black/70 to-transparent p-4 pt-16 text-xl font-bold tracking-tight text-white'>
                {item.kind === 'teaser' ? (
                  'We’re cooking something 👀'
                ) : item.kind === 'camp' ? (
                  // Lit up like the wall's Camp tile (see campFont.ts).
                  <span
                    className={clsx(
                      campFont.className,
                      'text-3xl font-normal text-[#ffc4f4] [text-shadow:0_0_14px_#ff3cd6,0_0_4px_#ffd6f8]',
                    )}
                  >
                    {item.title}
                  </span>
                ) : (
                  item.title
                )}
                <span aria-hidden>{item.kind === 'teaser' ? '↗' : '→'}</span>
              </span>
            )}
          </Link>
        ))}
      </div>
      <div className='pointer-events-none fixed inset-x-0 bottom-0 flex justify-center pb-[max(1rem,env(safe-area-inset-bottom))]'>
        {children}
      </div>
    </div>
  )
}
