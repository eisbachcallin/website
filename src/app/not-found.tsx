import Page from '@/components/layout/Page'
import SecretClown from '@/components/notfound/SecretClown'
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
      {/* Desktop: the text beside the window, around its middle (the
          tagline under the button). Phones: the text, the window, then the
          tagline. */}
      <div className='grid items-center gap-x-14 gap-y-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-y-6'>
        {/* Set like the about and camp pages' text (type/type.tsx). Its
            titles use the root layout's Inter, which isn't preloaded:
            importing layout/displayFont here would preload it everywhere. */}
        <div className='lg:col-start-1 lg:row-start-1 lg:self-end'>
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

        {/* Nobody, the secret clown, on his own select screen: Select him
            and he follows you. */}
        <div className='mx-auto w-full max-w-3xl lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:max-w-none'>
          <SecretClown />
        </div>

        {/* The punchline (the tagline of flyer-only event pages). */}
        <Tagline className='lg:col-start-1 lg:row-start-2 lg:self-start'>
          Don’t act like a clown, dance like one.
        </Tagline>
      </div>
    </Page>
  )
}
