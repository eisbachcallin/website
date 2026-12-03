import DitherBackdrop from '@/components/event/DitherBackdrop'
import { displayFont } from '@/components/layout/displayFont'
import Page from '@/components/layout/Page'
import clsx from 'clsx'
import Image from 'next/image'

// Placeholder shown between CAMP events.
// The full ticket-redemption page is preserved in `page.event.tsx.bak` —
// swap it back into `page.tsx` when the next CAMP event is planned.

type Photo = { src: string; height: number; alt: string }

/** Every photo is 1116px wide; `height` keeps each one's aspect ratio (no layout shift). */
const PHOTO_WIDTH = 1116

/**
 * Listed column by column: each run of three is one column of the collage.
 * The runs are picked to add up to (almost) the same height, so the columns end together.
 */
const photos: Photo[] = [
  { src: '/camp/1-03.png', height: 1404, alt: 'People dancing in red light' },
  {
    src: '/camp/1-02.png',
    height: 924,
    alt: 'A hand-painted wooden sign saying “Camp”',
  },
  { src: '/camp/1-01.png', height: 1032, alt: 'Glowing embers of a campfire' },
  {
    src: '/camp/2-03.png',
    height: 1092,
    alt: 'The crowd behind a red-lit metal grid',
  },
  {
    src: '/camp/2-02.png',
    height: 1560,
    alt: 'A neon alien head glowing blue',
  },
  { src: '/camp/2-01.png', height: 696, alt: 'Tents on a sunny meadow' },
  { src: '/camp/3-03.png', height: 1554, alt: 'A DJ playing in red light' },
  {
    src: '/camp/3-02.png',
    height: 840,
    alt: 'An old pool with “kids’ pool” painted on it in German',
  },
  {
    src: '/camp/3-01.png',
    height: 954,
    alt: 'Stairs leading down into pink light',
  },
  {
    src: '/camp/4-03.png',
    height: 774,
    alt: 'Blurry dancers under blue and purple lights',
  },
  {
    src: '/camp/4-02.png',
    height: 1884,
    alt: 'A star-shaped lamp glowing in the dark',
  },
  {
    src: '/camp/4-01.png',
    height: 702,
    alt: 'Red lights shining through a metal grid',
  },
]

const PER_COLUMN = 3
const columns = Array.from({ length: photos.length / PER_COLUMN }, (_, c) =>
  photos.slice(c * PER_COLUMN, (c + 1) * PER_COLUMN),
)

/** Slightly crooked, like prints pinned to a wall. Out of step with the columns on purpose. */
const tilts = [
  '-rotate-2',
  'rotate-[1.5deg]',
  '-rotate-1',
  'rotate-2',
  '-rotate-[1.5deg]',
]

const bounce = 'ease-[cubic-bezier(0.34,1.56,0.64,1)]'

export default function CampPage() {
  return (
    <Page className={displayFont.variable}>
      {/* The flyer wall's dither, quietly moving behind the prints. */}
      <DitherBackdrop />
      <div>
        <div className='grid gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-end lg:gap-16'>
          <h1 className='relative w-fit pt-4'>
            <span
              className={clsx(
                'absolute right-0 top-0 z-10 inline-flex translate-x-1/3 rotate-[-3deg] whitespace-nowrap rounded-full bg-accent px-3 py-1 text-sm font-semibold text-on-accent shadow-[0_6px_16px_-6px_rgb(0_0_0/0.45)] transition-transform duration-500 hover:rotate-[4deg] hover:scale-105 motion-reduce:transition-none sm:text-base',
                bounce,
              )}
            >
              Eisbach Callin
            </span>{' '}
            <span className='block font-display text-[6.5rem] font-extrabold leading-[0.8] tracking-[-0.055em] sm:text-[9.5rem] lg:text-[12rem]'>
              Camp
            </span>
          </h1>

          <div className='max-w-xl lg:pb-3'>
            <p className='text-balance font-display text-2xl font-semibold leading-[1.1] tracking-[-0.03em] sm:text-3xl'>
              Thanks for being there,{' '}
              <span className='whitespace-nowrap'>all of you.</span> See you
              next time!
            </p>
            <p className='mt-4 text-base leading-relaxed text-ink/85 sm:text-lg'>
              Questions, feedback, love letters?{' '}
              <span className='whitespace-nowrap'>Write to us:</span>
            </p>
            <a
              href='mailto:mail@eisbachcallin.com'
              className='mt-4 inline-flex items-center gap-2 rounded-full bg-ink px-5 py-2.5 font-medium text-paper transition hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent'
            >
              <svg
                aria-hidden
                viewBox='0 0 20 20'
                fill='none'
                stroke='currentColor'
                strokeWidth={1.6}
                strokeLinecap='round'
                strokeLinejoin='round'
                className='size-[1.1em]'
              >
                <rect x='2.5' y='4.5' width='15' height='11' rx='2' />
                <path d='m3 5.5 7 5.5 7-5.5' />
              </svg>
              mail@eisbachcallin.com
            </a>
          </div>
        </div>

        {/* Every second column hangs a little lower (positioned, so it doesn't push rows apart). */}
        <div className='mt-14 grid grid-cols-2 gap-x-4 gap-y-5 pb-8 sm:mt-20 sm:gap-x-6 sm:gap-y-7 sm:pb-14 md:grid-cols-4'>
          {columns.map((column, c) => (
            <div
              key={c}
              className={clsx(
                'relative space-y-5 sm:space-y-7',
                c % 2 && 'top-8 sm:top-14',
              )}
            >
              {column.map((photo, r) => (
                <Image
                  key={photo.src}
                  src={photo.src}
                  alt={photo.alt}
                  width={PHOTO_WIDTH}
                  height={photo.height}
                  sizes='(min-width: 1328px) 290px, (min-width: 768px) calc(25vw - 30px), (min-width: 640px) calc(50vw - 36px), calc(50vw - 24px)'
                  // Above the fold: the top two rows on wide screens (on a big
                  // one, the tall star lamp in the last column is the LCP), the
                  // first two columns' top two on phones. The largest image
                  // differs by screen size, so no preload (per the Next docs),
                  // just eager loading and a priority hint.
                  loading={r < 2 ? 'eager' : 'lazy'}
                  fetchPriority={
                    r === 0 || (c < 2 && r === 1) ? 'high' : 'auto'
                  }
                  className={clsx(
                    'relative block h-auto w-full border border-frame bg-ink/[0.06] shadow-[0_18px_40px_-22px_rgb(0_0_0/0.55)] transition-transform duration-500 hover:z-10 hover:rotate-0 hover:scale-[1.04] motion-reduce:transition-none',
                    bounce,
                    tilts[(c * PER_COLUMN + r) % tilts.length],
                  )}
                />
              ))}
            </div>
          ))}
        </div>

        <p className='mt-12 text-balance text-center font-display text-5xl font-bold leading-[0.95] tracking-[-0.045em] sm:mt-16 sm:text-7xl'>
          Until next time.
        </p>
      </div>
    </Page>
  )
}
