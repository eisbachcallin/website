'use client'

import Logo from '@/assets/Logo'
import ThemeToggle from '@/components/layout/ThemeToggle'
import clsx from 'clsx'
import Link from 'next/link'
import { usePathname } from 'next/navigation'

const navigation = [
  { name: 'About', href: '/about' },
  { name: 'Camp', href: '/camp' },
]

export default function Header() {
  const pathname = usePathname()

  return (
    <header className='pointer-events-none fixed inset-x-0 top-0 z-30 px-3 pt-3 sm:px-4'>
      <nav
        aria-label='Main'
        className='glass pointer-events-auto mx-auto flex max-w-7xl items-center justify-between gap-2 rounded-full border border-ink/10 py-1 pl-1.5 pr-1 shadow-[0_8px_30px_-12px_rgb(0_0_0/0.25)]'
      >
        <Link
          href='/'
          className='group flex items-center gap-2 rounded-full py-1 pl-1 pr-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent'
        >
          <Logo className='size-8 fill-ink transition-transform duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:-rotate-12 group-hover:scale-110' />
          <span className='text-[15px] font-semibold tracking-tight max-[359px]:sr-only'>
            Eisbach Callin
          </span>
        </Link>
        <div className='flex items-center gap-0.5'>
          {navigation.map((item) => {
            const active =
              pathname === item.href || pathname.startsWith(`${item.href}/`)
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={clsx(
                  'rounded-full px-2.5 py-2 text-[15px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:px-3.5',
                  active ? 'bg-ink text-paper' : 'text-ink hover:bg-ink/[0.06]',
                )}
              >
                {item.name}
              </Link>
            )
          })}
          <ThemeToggle />
        </div>
      </nav>
    </header>
  )
}
