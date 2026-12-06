'use client'

import SortSwitch from '@/components/gallery/SortSwitch'
import MotionToggle from '@/components/layout/MotionToggle'
import MuteToggle from '@/components/layout/MuteToggle'
import ThemeToggle from '@/components/layout/ThemeToggle'
import clsx from 'clsx'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import HeaderLogo from './HeaderLogo'

const navigation = [
  { name: 'Home', href: '/' },
  { name: 'About', href: '/about' },
  { name: 'Camp', href: '/camp' },
]

const isActive = (pathname: string, href: string) =>
  href === '/'
    ? pathname === '/'
    : pathname === href || pathname.startsWith(`${href}/`)

/**
 * The small round glass buttons in the bottom-left corner. The one hovered
 * or focused comes forward, so its tooltip shows over its neighbours where
 * they sit side by side.
 */
const roundButton =
  'glass size-10 rounded-full border border-ink/10 shadow-[0_8px_30px_-12px_rgb(0_0_0/0.3)] transition-colors hover:z-10 hover:bg-surface focus-visible:z-10'

/**
 * The logo in the top-left corner, a glass bar with the three pages at the
 * top centre (the same size on every page), and the display controls in the
 * bottom-left corner: mute, pause and the theme everywhere, the wall's order
 * on the homepage.
 */
export default function Header() {
  const pathname = usePathname()
  const home = pathname === '/'
  const about = pathname === '/about'
  const active = navigation.findIndex((item) => isActive(pathname, item.href))

  return (
    <>
      <header>
        <HeaderLogo className='fixed left-[max(0.75rem,env(safe-area-inset-left))] top-[max(13px,env(safe-area-inset-top))] z-30 sm:left-[max(1.25rem,env(safe-area-inset-left))]' />

        {/* Centred on the window (50vw, not the scrollbar-less viewport), so
            it sits in the same spot whether the page scrolls or not. */}
        <nav
          aria-label='Main'
          className='glass fixed left-[50vw] top-[max(13px,env(safe-area-inset-top))] z-30 grid h-11 -translate-x-1/2 grid-cols-[repeat(3,3.75rem)] rounded-full border border-ink/10 p-1 shadow-[0_8px_30px_-12px_rgb(0_0_0/0.3)] min-[350px]:grid-cols-[repeat(3,4.25rem)] min-[375px]:grid-cols-[repeat(3,4.75rem)]'
        >
          {/* The active page's pill; slides between the three, gone on pages
              that aren't one of them (an event, a 404). */}
          <span
            aria-hidden
            className={clsx(
              'absolute inset-y-1 left-1 w-[calc((100%-0.5rem)/3)] rounded-full bg-ink transition-[translate,transform,opacity] duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)] motion-reduce:transition-none',
              active < 0 ? 'scale-90 opacity-0' : 'opacity-100',
            )}
            style={{
              translate: `${Math.max(active, 0) * 100}% 0`,
            }}
          />
          {navigation.map((item, i) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={i === active ? 'page' : undefined}
              className={clsx(
                'relative grid place-items-center rounded-full text-sm font-medium transition-colors duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                i === active ? 'text-paper' : 'text-ink hover:bg-ink/[0.06]',
              )}
            >
              {item.name}
            </Link>
          ))}
        </nav>
      </header>

      {/* A little stack in the bottom-left corner: the wall's order (on the
          homepage), mute and pause, and the theme at the bottom. On the
          homepage on phones and tablets the flyer caption spans the bottom,
          so there it sits just above the caption. On the other pages on
          phones, mute, pause and theme sit side by side instead, low in the
          corner, so they cover less of the page scrolling under them (an
          event page's ticket date). So they do on /about at any size: the
          strip down its left edge has the desktop icons and the buddy under
          them (buddy.module.css), and a column of three would reach up into
          the buddy's spot on a short screen. */}
      <div
        role='group'
        aria-label='Display'
        data-display-controls
        className={clsx(
          'fixed left-[max(0.75rem,env(safe-area-inset-left))] z-30 flex gap-2 sm:left-[max(1.25rem,env(safe-area-inset-left))]',
          home
            ? 'bottom-[calc(max(0.875rem,env(safe-area-inset-bottom))+3rem)] flex-col lg:bottom-[max(0.875rem,env(safe-area-inset-bottom))]'
            : clsx(
                'bottom-[max(0.875rem,env(safe-area-inset-bottom))] flex-row',
                !about && 'sm:flex-col',
              ),
        )}
      >
        {home && <SortSwitch className={roundButton} />}
        <MuteToggle className={roundButton} />
        <MotionToggle className={roundButton} />
        <ThemeToggle className={roundButton} />
      </div>
    </>
  )
}
