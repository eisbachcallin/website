import Buddy from '@/components/buddy/Buddy'
import Footer from '@/components/navigation/Footer'
import Intro from '@/components/intro/Intro'
import IntroScript from '@/components/intro/IntroScript'
import ThemeColor from '@/components/layout/ThemeColor'
import Header from '@/components/navigation/Header'
import clsx from 'clsx'
import type { Metadata } from 'next'
import { Geist_Mono, Instrument_Sans } from 'next/font/google'
import './globals.css'
import { Providers } from './providers'

// Text and headlines: a calm, modern grotesque with a width axis, so
// headlines can go condensed like a flyer (`font-condensed`).
const sans = Instrument_Sans({
  subsets: ['latin'],
  axes: ['wdth'],
  variable: '--font-sans',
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
      className={clsx(sans.variable, mono.variable, 'scroll-smooth')}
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
