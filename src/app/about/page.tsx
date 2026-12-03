import Page from '@/components/layout/Page'
import ResidentSection from '@/components/ResidentSection'
import residents from '@/config/residents'
import { Metadata } from 'next'
import Image from 'next/image'

export const metadata: Metadata = {
  title: 'About Munich’s finest dance party',
}

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent'

const socials = [
  { name: 'Instagram', href: 'https://www.instagram.com/eisbachcallin/' },
  { name: 'Mixcloud', href: 'https://www.mixcloud.com/eisbachcallin/' },
]

const MailIcon = () => (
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
)

export default function About() {
  return (
    <Page>
      <header>
        <h1 className='font-condensed text-balance text-5xl font-bold leading-[0.95] tracking-[-0.03em] sm:text-7xl xl:text-wrap'>
          Eisbach Callin is an underground dance party at home in Munich,
          Germany since 2010.
        </h1>

        <div className='mt-10 grid gap-x-12 gap-y-10 sm:mt-14 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-end'>
          {/* The crowd, with the tagline slapped on like a sticker. */}
          <figure className='relative lg:order-2'>
            <Image
              preload
              width={2048}
              height={1365}
              sizes='(min-width: 1280px) 690px, (min-width: 1024px) calc(58.3vw - 56px), (min-width: 640px) calc(100vw - 48px), calc(100vw - 32px)'
              src='/about/group.jpg'
              alt='An underground dance party from Eisbach Callin'
              className='aspect-[3/2] w-full border border-frame object-cover'
            />
            <p className='absolute -left-1.5 -top-4 inline-flex rotate-[-3deg] rounded-full bg-accent px-3 py-1 text-sm font-semibold text-on-accent shadow-[0_6px_16px_-6px_rgb(0_0_0/0.45)] transition-transform duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:rotate-[4deg] hover:scale-105 motion-reduce:transition-none sm:-left-3'>
              Don’t act like a clown, dance like one
            </p>
          </figure>

          <div className='flex max-w-2xl flex-col gap-6 lg:order-1 lg:max-w-none'>
            <p className='text-xl leading-snug sm:text-2xl'>
              All of this is only possible through the dedication and love of
              all of our supporters. Hugs and kisses for your support over the{' '}
              <span className='whitespace-nowrap'>years! 🤗🤗😚😚</span>
            </p>
            <div>
              <p className='text-base leading-relaxed text-ink/85 sm:text-lg'>
                Don’t be shy and send us an email or follow us on our Instagram
                channel! Feel free to give our recordings a listen too on
                Mixcloud! We don’t record much, but when we do, it’s usually
                pretty good.
              </p>

              <div className='mt-8 flex flex-wrap gap-3'>
                <a
                  href='mailto:mail@eisbachcallin.com'
                  className={`inline-flex items-center gap-2 rounded-full bg-ink px-5 py-2.5 font-medium text-paper transition hover:-translate-y-0.5 ${focusRing}`}
                >
                  <MailIcon />
                  Email us
                </a>
                {socials.map((social) => (
                  <a
                    key={social.name}
                    href={social.href}
                    target='_blank'
                    rel='noopener noreferrer'
                    className={`group inline-flex items-center gap-1.5 rounded-full border border-ink/15 px-5 py-2.5 font-medium transition-colors hover:bg-ink/[0.06] ${focusRing}`}
                  >
                    {social.name}
                    <span
                      aria-hidden
                      className='text-accent transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:-translate-y-0.5 group-hover:translate-x-0.5'
                    >
                      ↗
                    </span>
                  </a>
                ))}
              </div>
            </div>
          </div>
        </div>
      </header>

      <div className='mt-20 sm:mt-28'>
        <ResidentSection residents={residents} label='Residents' />
      </div>
    </Page>
  )
}
