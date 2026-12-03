import Page from '@/components/layout/Page'
import clsx from 'clsx'
import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'

export const metadata: Metadata = {
  title: 'Page not found',
  description: 'The requested event could not be found.',
}

const bounce = 'ease-[cubic-bezier(0.34,1.56,0.64,1)]'

export default function NotFound() {
  return (
    <Page className='flex min-h-dvh flex-col justify-center'>
      <div className='grid items-center gap-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16'>
        <div>
          <p
            className={clsx(
              'inline-flex rotate-[-3deg] rounded-full bg-accent px-3 py-1 font-mono text-sm font-semibold tabular-nums text-on-accent transition-transform duration-500 hover:rotate-[4deg] hover:scale-105 motion-reduce:transition-none',
              bounce,
            )}
          >
            404
          </p>
          <h1 className='font-condensed mt-5 text-balance text-5xl font-bold leading-[0.95] tracking-[-0.03em] sm:text-7xl'>
            This page doesn’t exist.
          </h1>
          <p className='mt-5 max-w-md text-pretty text-base leading-relaxed text-ink/85 sm:text-lg'>
            Check home to find all upcoming or past Eisbach Callin events.
          </p>
          <Link
            href='/'
            className='group mt-8 inline-flex items-center gap-2 rounded-full bg-ink px-5 py-2.5 font-medium text-paper transition hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent'
          >
            <span
              aria-hidden
              className={clsx(
                'transition-transform duration-300 group-hover:-translate-x-1',
                bounce,
              )}
            >
              ←
            </span>
            Back to the flyers
          </Link>
        </div>

        <figure>
          <Image
            preload
            src='/error/404.jpg'
            width={1200}
            height={800}
            sizes='(min-width: 1328px) 681px, (min-width: 1024px) calc(58.33vw - 65px), (min-width: 640px) calc(100vw - 48px), calc(100vw - 32px)'
            alt='A clown in a red suit dancing down a long flight of stairs'
            className={clsx(
              'block h-auto w-full rotate-[1.5deg] border border-frame bg-ink/[0.06] shadow-[0_24px_50px_-28px_rgb(0_0_0/0.6)] transition-transform duration-500 hover:rotate-0 motion-reduce:transition-none',
              bounce,
            )}
          />
          {/* Same treatment as the tagline on flyer-only event pages. */}
          <figcaption className='font-condensed mt-5 text-balance text-right text-3xl font-bold leading-[0.95] tracking-[-0.02em] text-accent sm:text-4xl'>
            Don’t act like a clown, dance like one.
          </figcaption>
        </figure>
      </div>
    </Page>
  )
}
