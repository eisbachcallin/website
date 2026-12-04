import Page from '@/components/layout/Page'
import DancingClown from '@/components/three/DancingClown'
import {
  Actions,
  Lead,
  PageHeader,
  pill,
  Tagline,
} from '@/components/type/type'
import clsx from 'clsx'
import type { Metadata } from 'next'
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
        {/* Set like the about and camp pages' text (type/type.tsx). Its
            titles use the root layout's Inter, which isn't preloaded:
            importing layout/displayFont here would preload it everywhere. */}
        <div>
          <PageHeader
            eyebrow='404 · Not found'
            title='This page doesn’t exist.'
          />
          <Lead className='max-w-md'>
            Check home to find all upcoming or past{' '}
            <span className='whitespace-nowrap'>Eisbach Callin</span> events.
          </Lead>
          <Actions className='mt-5'>
            <Link href='/' className={pill({ tone: 'solid' })}>
              <span
                aria-hidden
                className={clsx(
                  'transition-transform duration-300 group-hover:-translate-x-1 motion-reduce:transition-none',
                  bounce,
                )}
              >
                ←
              </span>
              Back to the flyers
            </Link>
          </Actions>
        </div>

        <figure className='mx-auto w-full max-w-[min(100%,66dvh)]'>
          <DancingClown />
          {/* The punchline, the tagline of flyer-only event pages. */}
          <figcaption className='-mt-2 text-right'>
            <Tagline>Don’t act like a clown, dance like one.</Tagline>
          </figcaption>
        </figure>
      </div>
    </Page>
  )
}
