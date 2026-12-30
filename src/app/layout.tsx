import Buddy from '@/components/buddy/Buddy'
import Footer from '@/components/navigation/Footer'
import Intro from '@/components/intro/Intro'
import IntroScript from '@/components/intro/IntroScript'
import ThemeColor from '@/components/layout/ThemeColor'
import Header from '@/components/navigation/Header'
import clsx from 'clsx'
import type { Metadata } from 'next'
import { Geist_Mono, Instrument_Sans, Inter } from 'next/font/google'
import './globals.css'
import { Providers } from './providers'

// Body copy.
const sans = Instrument_Sans({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-sans',
})

// Titles (`font-display`). Not preloaded, so the wall never fetches it; pages
// with titles preload their own copy (layout/displayFont.ts). The 404 uses
// this one: fonts the root not-found imports are preloaded on every route.
const display = Inter({
  subsets: ['latin'],
  axes: ['opsz'],
  display: 'swap',
  preload: false,
  variable: '--font-display',
})

// Only for numbers and small meta: dates, doors, prices.
const mono = Geist_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
})

export const metadata: Metadata = {
  title: {
    template: '%s · Eisbach Callin',
    default: 'Eisbach Callin · underground rave in Munich since 2010',
  },
  description:
    'Underground rave in Munich since 2010. Don’t act like a clown, dance like one.',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html
      lang='en'
      // Paused motion turns smooth scrolling off too (MotionToggle.tsx).
      className={clsx(
        sans.variable,
        display.variable,
        mono.variable,
        'motion-safe:scroll-smooth',
      )}
      data-scroll-behavior='smooth'
      suppressHydrationWarning
    >
      <head>
        {/* Decides before the first paint whether the intro plays. */}
        <IntroScript />
      </head>
      <body>
        <Intro />
        <Providers>
          <ThemeColor />
          <Header />
          <main className='min-h-dvh'>{children}</main>
          <Footer />
          <Buddy />
        </Providers>
      </body>
    </html>
  )
}
