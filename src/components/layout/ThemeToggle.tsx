'use client'

import Tooltip from '@/components/navigation/Tooltip'
import clsx from 'clsx'
import { useTheme } from 'next-themes'

const icon =
  'col-start-1 row-start-1 size-[18px] transition-[opacity,transform] duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)] motion-reduce:transition-none'

/**
 * Moon/sun icon button: shows the theme a click switches to. The icon, the
 * tooltip and the label follow html[data-theme] in CSS (next-themes sets it
 * before the first paint), so the right ones show from the first frame, with
 * no swap when React hydrates.
 */
export default function ThemeToggle({ className }: { className?: string }) {
  const { resolvedTheme, setTheme } = useTheme()

  return (
    <button
      type='button'
      onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
      className={clsx(
        'group relative grid cursor-pointer place-items-center text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
        className,
      )}
    >
      <span className='sr-only dark:hidden'>Switch to dark mode</span>
      <span className='sr-only hidden dark:inline'>Switch to light mode</span>
      <span
        aria-hidden
        className='grid size-[18px] transition-transform duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-active:scale-90 motion-reduce:transition-none [@media(hover:hover)]:group-hover:rotate-[24deg]'
      >
        {/* Sun */}
        <svg
          viewBox='0 0 24 24'
          fill='none'
          stroke='currentColor'
          strokeWidth='1.8'
          strokeLinecap='round'
          className={clsx(
            icon,
            '-rotate-90 scale-50 opacity-0 dark:rotate-0 dark:scale-100 dark:opacity-100',
          )}
        >
          <circle cx='12' cy='12' r='4.2' />
          <path d='M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6' />
        </svg>
        {/* Moon */}
        <svg
          viewBox='0 0 24 24'
          className={clsx(
            icon,
            'opacity-100 dark:rotate-90 dark:scale-50 dark:opacity-0',
          )}
        >
          <path
            fill='currentColor'
            d='M20.3 14.7A8.5 8.5 0 0 1 9.3 3.7a8.5 8.5 0 1 0 11 11Z'
          />
        </svg>
      </span>
      <Tooltip>
        <span className='dark:hidden'>Dark mode</span>
        <span className='hidden dark:inline'>Light mode</span>
      </Tooltip>
    </button>
  )
}
