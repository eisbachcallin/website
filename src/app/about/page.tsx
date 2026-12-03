import DitherBackdrop from '@/components/event/DitherBackdrop'
import { displayFont } from '@/components/layout/displayFont'
import AboutDesktop from '@/components/select/desktop/AboutDesktop'
import desktop from '@/components/select/desktop/desktop.module.css'
import residents from '@/config/residents'
import clsx from 'clsx'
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
    className='size-4'
  >
    <rect x='2.5' y='4.5' width='15' height='11' rx='2' />
    <path d='m3 5.5 7 5.5 7-5.5' />
  </svg>
)

/** A small section label, like the event page's. */
const Label = ({ children }: { children: React.ReactNode }) => (
  <h2 className='text-[13px] font-semibold text-muted'>{children}</h2>
)

/**
 * About: who we are on the left (set like an event page's info column),
 * and on the rest of the screen a little desktop: the residents' character
 * select in a classic Windows window, plus an "Urgent" note, both
 * draggable. Phones: the windows first, the text below.
 */
export default function About() {
  return (
    <div
      // The buddy's default spot moves clear of the windows here (buddy.module.css).
      data-about-desktop=''
      className={clsx(
        desktop.about,
        // The title's face (and its preload, this page only).
        displayFont.variable,
        // One screen from 768px: no page scroll, no footer.
        'md:[body:has(&)_footer]:hidden md:[html:has(&)]:overflow-hidden',
      )}
    >
      <DitherBackdrop />

      <AboutDesktop residents={residents} />

      <article className={desktop.text}>
        <div className={desktop.textInner}>
          <header>
            <p className='font-mono text-[13px] tabular-nums text-muted'>
              Munich, Germany · since 2010
            </p>
            <h1 className='mt-1.5 text-balance font-display text-[2.25rem] font-bold leading-[0.98] tracking-[-0.035em] [@media(min-width:1024px)_and_(min-height:761px)]:text-[2.5rem]'>
              Eisbach Callin is an underground dance party in Munich.
            </h1>
          </header>

          <p className='mt-4 text-[15px] leading-relaxed text-ink/85'>
            We’ve been throwing it since 2010, and all of it only works because
            of the people who keep showing up. Hugs and kisses for your support
            over the years! <span className='whitespace-nowrap'>🤗😚</span>
          </p>

          {/* The crowd, with the tagline slapped on like a sticker. On short
              screens (a 1280×720 laptop) the photo and the title are a little
              smaller, so the column fits above the pause and theme buttons
              without scrolling. */}
          <figure className='relative mt-6'>
            <Image
              width={2048}
              height={1365}
              sizes='(min-width: 768px) min(28rem, 30vw), (min-width: 576px) 34rem, calc(100vw - 32px)'
              src='/about/group.jpg'
              alt='A crowd dancing at an Eisbach Callin party'
              loading='eager'
              className='aspect-[2/1] w-full border border-frame object-cover [@media(min-width:768px)_and_(max-height:760px)]:aspect-[4/1] [@media(min-width:768px)_and_(min-height:761px)_and_(max-height:800px)]:aspect-[3/1]'
            />
            <p className='absolute -left-1.5 -top-3 inline-flex rotate-[-3deg] rounded-full bg-accent px-2.5 py-0.5 text-[13px] font-semibold text-on-accent shadow-[0_6px_16px_-6px_rgb(0_0_0/0.45)] transition-transform duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:rotate-[4deg] hover:scale-105 motion-reduce:transition-none'>
              Don’t act like a clown, dance like one
            </p>
          </figure>

          <section className='mt-6 border-t border-ink/10 pt-4'>
            <Label>Say hi</Label>
            <p className='mt-1.5 text-sm leading-relaxed text-ink/85'>
              Send us an email or find us on Instagram. Our recordings live on
              Mixcloud: we don’t record much, but when we do, it’s usually
              pretty good.
            </p>
            <div className='mt-3 flex flex-wrap gap-2'>
              <a
                href='mailto:mail@eisbachcallin.com'
                className={`inline-flex h-9 items-center gap-1.5 rounded-full bg-ink px-3.5 text-[13px] font-medium text-paper transition hover:-translate-y-0.5 motion-reduce:transition-none ${focusRing}`}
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
                  className={`group inline-flex h-9 items-center gap-1 rounded-full border border-ink/15 px-3.5 text-[13px] font-medium transition-colors hover:bg-ink/[0.06] ${focusRing}`}
                >
                  {social.name}
                  <span
                    aria-hidden
                    className='text-accent transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:-translate-y-0.5 group-hover:translate-x-0.5 motion-reduce:transition-none'
                  >
                    ↗
                  </span>
                  <span className='sr-only'> (opens in a new tab)</span>
                </a>
              ))}
            </div>
          </section>
        </div>
      </article>
    </div>
  )
}
