'use client'

import Logo from '@/assets/Logo'
import SortSwitch from '@/components/gallery/SortSwitch'
import ThemeToggle from '@/components/layout/ThemeToggle'
import clsx from 'clsx'
import Link from 'next/link'
import { usePathname } from 'next/navigation'

const navigation = [
  { name: 'About', href: '/about' },
  { name: 'Camp', href: '/camp' },
]

/**
 * A small bar floating at the top centre. It holds the same things on every
 * page, so its size never changes as you move around the site.
 */
export default function Header() {
  const pathname = usePathname()

  return (
    <header className='pointer-events-none fixed inset-x-0 top-0 z-30 flex justify-center px-2 pt-3'>
      <nav
        aria-label='Main'
        className='glass pointer-events-auto flex max-w-full items-center gap-1 rounded-full border border-ink/10 p-1 shadow-[0_8px_30px_-12px_rgb(0_0_0/0.3)]'
      >
        <Link
          href='/'
          aria-label='Eisbach Callin, all flyers'
          className='group grid size-8 shrink-0 place-items-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent'
        >
          <Logo className='size-7 fill-ink transition-transform duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:-rotate-12 group-hover:scale-110' />
        </Link>
        {navigation.map((item) => {
          const active =
            pathname === item.href || pathname.startsWith(`${item.href}/`)
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={clsx(
                'flex min-h-8 items-center rounded-full px-2.5 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                active ? 'bg-ink text-paper' : 'text-ink hover:bg-ink/[0.06]',
              )}
            >
              {item.name}
            </Link>
          )
        })}
        <span aria-hidden className='mx-0.5 h-5 w-px shrink-0 bg-ink/15' />
        <SortSwitch />
        <ThemeToggle className='shrink-0' />
      </nav>
    </header>
  )
}
