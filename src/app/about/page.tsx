import DitherBackdrop from '@/components/event/DitherBackdrop'
import { displayFont } from '@/components/layout/displayFont'
import { InfoColumn, InfoSplit } from '@/components/layout/InfoPanel'
import AboutDesktop from '@/components/select/desktop/AboutDesktop'
import desktop from '@/components/select/desktop/desktop.module.css'
import {
  Actions,
  Body,
  ExternalArrow,
  Lead,
  MailIcon,
  PageHeader,
  pill,
  Section,
  type,
} from '@/components/type/type'
import residents from '@/config/residents'
import clsx from 'clsx'
import { Metadata } from 'next'
import Image from 'next/image'

export const metadata: Metadata = {
  title: 'About Munich’s finest dance party',
}

const socials = [
  { name: 'Instagram', href: 'https://www.instagram.com/eisbachcallin/' },
  { name: 'Mixcloud', href: 'https://www.mixcloud.com/eisbachcallin/' },
]

/**
 * About: a little desktop (the residents' character select in a classic
 * Windows window, plus an "Urgent" note, both draggable, and the desktop
 * icons), and who we are on the right, an info column like an event
 * page's, which "Hide info" slides away (InfoPanel.tsx). Phones: the
 * windows first, the text below.
 */
export default function About() {
  return (
    <InfoSplit
      storageKey='ec-about-info'
      infoId='about-info'
      // The buddy's default spot moves clear of the windows here
      // (buddy.module.css).
      data-about-desktop=''
      className={clsx(
        desktop.about,
        // The title's face (and its preload, this page only).
        displayFont.variable,
        // One screen on a split screen: no page scroll, no footer.
        '[@media(min-width:768px)_and_(min-aspect-ratio:4/5)]:[body:has(&)_footer]:hidden [@media(min-width:768px)_and_(min-aspect-ratio:4/5)]:[html:has(&)]:overflow-hidden',
      )}
    >
      <DitherBackdrop />

      <AboutDesktop residents={residents} />

      <InfoColumn className={desktop.text}>
        <div className={desktop.textInner}>
          <PageHeader
            eyebrow='Munich, Germany · since 2010'
            title='Eisbach Callin is an underground dance party in Munich.'
          />

          <Lead>
            We’ve been throwing it since 2010, and all of it only works because
            of the people who keep showing up. Hugs and kisses for your support
            over the <span className='whitespace-nowrap'>years! 🤗😚</span>
          </Lead>

          {/* The crowd, with the tagline slapped on like a sticker. No
              frame: the flyers' resting shadow sets it off the paper. On a
              split screen it gives way when the column runs out of height:
              flatter, never the text scrolling (desktop.module.css). */}
          <figure className={clsx(desktop.photo, 'relative mt-5')}>
            <Image
              width={2048}
              height={1365}
              sizes='(min-width: 768px) and (min-aspect-ratio: 4/5) min(28rem, 30vw), (min-width: 576px) 34rem, calc(100vw - 32px)'
              src='/about/group.jpg'
              alt='A crowd dancing at an Eisbach Callin party'
              loading='eager'
              className='aspect-[2/1] w-full bg-ink/[0.06] object-cover shadow-[0_6px_10px_-3px_rgb(0_0_0/var(--rest-shade))] [--rest-shade:0.42] dark:[--rest-shade:0.75]'
            />
            <p className={clsx(type.sticker, 'absolute -left-1.5 -top-3')}>
              Don’t act like a clown, dance like one
            </p>
          </figure>

          <Section label='Say hi'>
            <Body>
              Send us an email or find us on Instagram. Our recordings live on
              Mixcloud: we don’t record much, but when we do, it’s usually
              pretty good.
            </Body>
            <Actions>
              <a
                href='mailto:mail@eisbachcallin.com'
                className={pill({ tone: 'solid' })}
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
                  className={pill()}
                >
                  {social.name}
                  <ExternalArrow />
                </a>
              ))}
            </Actions>
          </Section>
        </div>
      </InfoColumn>
    </InfoSplit>
  )
}
