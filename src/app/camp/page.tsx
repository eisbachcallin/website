import DitherBackdrop from '@/components/event/DitherBackdrop'
import { displayFont } from '@/components/layout/displayFont'
import { InfoColumn, InfoSplit } from '@/components/layout/InfoPanel'
import {
  Actions,
  Body,
  Lead,
  MailIcon,
  PageHeader,
  pill,
  Section,
  Tagline,
} from '@/components/type/type'
import clsx from 'clsx'
import Image from 'next/image'
import styles from './camp.module.css'

// Placeholder shown between CAMP events.
// The full ticket-redemption page is preserved in `page.event.tsx.bak` —
// swap it back into `page.tsx` when the next CAMP event is planned.

type Photo = { src: string; height: number; alt: string }

/** Every photo is 1116px wide; `height` keeps each one's aspect ratio (no layout shift). */
const PHOTO_WIDTH = 1116

/**
 * Four runs of three, each run one column on a laptop. The runs are picked
 * to add up to (almost) the same height, so the columns end together
 * (camp.module.css relies on it: a run is about 3.01 times its width).
 */
const runs: Photo[][] = [
  [
    { src: '/camp/1-03.png', height: 1404, alt: 'People dancing in red light' },
    {
      src: '/camp/1-02.png',
      height: 924,
      alt: 'A hand-painted wooden sign saying “Camp”',
    },
    {
      src: '/camp/1-01.png',
      height: 1032,
      alt: 'Glowing embers of a campfire',
    },
  ],
  [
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
  ],
  [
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
  ],
  [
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
  ],
]

/** Two columns of two runs on phones and tablets, four columns of one on a split screen from 1024px. */
const pairs = [runs.slice(0, 2), runs.slice(2)]

/**
 * The photos on the left, the text on the right as an info column like an
 * event page's, which "Hide info" slides away while the photos grow into
 * the room (InfoPanel.tsx). Phones: the text first, then the photos.
 */
export default function CampPage() {
  return (
    <InfoSplit
      storageKey='ec-camp-info'
      infoId='camp-info'
      className={clsx(
        styles.camp,
        // The title's face (and its preload, this page only).
        displayFont.variable,
        // A split screen has no footer (the text column would cover it);
        // from 1024px it's one screen, like the about and event pages: the
        // photos are sized to fit, no page scroll.
        '[@media(min-width:768px)_and_(min-aspect-ratio:4/5)]:[body:has(&)_footer]:hidden [@media(min-width:1024px)_and_(min-aspect-ratio:4/5)]:[html:has(&)]:overflow-hidden',
      )}
    >
      {/* The flyer wall's dither, quietly moving behind the photos. */}
      <DitherBackdrop />

      <InfoColumn className={styles.text}>
        <div className={styles.textInner}>
          <PageHeader
            eyebrow='17–18 Jul 2026 · Invite only'
            // The name stays on one line: "Eisbach Callin / Camp".
            title={'Eisbach\u00a0Callin Camp'}
          />

          <Lead>
            Thanks for being there,{' '}
            <span className='whitespace-nowrap'>all of you!</span>
          </Lead>

          <Section label='Write to us'>
            <Body>
              Questions, feedback, love letters? We’d love to hear them.
            </Body>
            <Actions>
              <a
                href='mailto:mail@eisbachcallin.com'
                className={pill({ tone: 'solid' })}
              >
                <MailIcon />
                mail@eisbachcallin.com
              </a>
            </Actions>
          </Section>

          <Tagline className='mt-5'>Until next time.</Tagline>
        </div>
      </InfoColumn>

      <div className={styles.photos}>
        {pairs.map((pair, p) => (
          <div key={p} className={styles.pair}>
            {pair.map((run, r) => (
              <div key={r} className={styles.run}>
                {run.map((photo) => (
                  <Image
                    key={photo.src}
                    src={photo.src}
                    alt={photo.alt}
                    width={PHOTO_WIDTH}
                    height={photo.height}
                    // Split screen from 1024px: one column of four, as wide
                    // as the height allows (camp.module.css: about
                    // (100vh - 120px) / 3.02) or the width with the text
                    // hidden (the larger: (100vw - 188px) / 4); one of two
                    // below (the same, 2 up, from 768px), and on phones.
                    sizes='(min-width: 1024px) and (min-aspect-ratio: 4/5) min(33.2vh - 40px, 25vw - 47px), (min-width: 768px) and (min-aspect-ratio: 4/5) calc(50vw - 82px), calc(50vw - 22px)'
                    // On a laptop they're all on the first screen.
                    loading='eager'
                    className={styles.photo}
                  />
                ))}
              </div>
            ))}
          </div>
        ))}
      </div>
    </InfoSplit>
  )
}
