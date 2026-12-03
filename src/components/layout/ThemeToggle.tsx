'use client'

import clsx from 'clsx'
import { useTheme } from 'next-themes'
import { useSyncExternalStore } from 'react'

const noop = () => () => {}

/** Sun/moon icon button. The theme only matters for colours, so it stays tiny. */
export default function ThemeToggle({ className }: { className?: string }) {
  const { resolvedTheme, setTheme } = useTheme()
  // The theme is only known in the browser; render a neutral icon on the server.
  const mounted = useSyncExternalStore(
    noop,
    () => true,
    () => false,
  )
  const dark = mounted && resolvedTheme === 'dark'

  return (
    <button
      type='button'
      onClick={() => setTheme(dark ? 'light' : 'dark')}
      aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={dark ? 'Light mode' : 'Dark mode'}
      className={clsx(
        'group grid size-8 cursor-pointer place-items-center rounded-full text-ink transition-colors hover:bg-ink/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
        className,
      )}
    >
      <svg
        viewBox='0 0 24 24'
        aria-hidden
        className='size-[18px] transition-transform duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:rotate-[24deg] group-active:scale-90'
      >
        {dark ? (
          // Sun
          <g
            fill='none'
            stroke='currentColor'
            strokeWidth='1.8'
            strokeLinecap='round'
          >
            <circle cx='12' cy='12' r='4.2' />
            <path d='M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6' />
          </g>
        ) : (
          // Moon
          <path
            fill='currentColor'
            d='M20.3 14.7A8.5 8.5 0 0 1 9.3 3.7a8.5 8.5 0 1 0 11 11Z'
          />
        )}
      </svg>
    </button>
  )
}
