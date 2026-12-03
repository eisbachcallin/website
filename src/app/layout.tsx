import Footer from '@/components/navigation/Footer'
import ThemeColor from '@/components/layout/ThemeColor'
import Header from '@/components/navigation/Header'
import clsx from 'clsx'
import type { Metadata } from 'next'
import { Bricolage_Grotesque, Geist_Mono } from 'next/font/google'
import './globals.css'
import { Providers } from './providers'

// Display and text: a grotesque with a bit of mischief (variable width + optical size).
const sans = Bricolage_Grotesque({
  subsets: ['latin'],
  axes: ['opsz', 'wdth'],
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
      <body>
        <Providers>
          <ThemeColor />
          <Header />
          <main className='min-h-dvh'>{children}</main>
          <Footer />
        </Providers>
      </body>
    </html>
  )
}
