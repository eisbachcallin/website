'use client'

import Tooltip from '@/components/navigation/Tooltip'
import clsx from 'clsx'
import { useState } from 'react'
import { setGalleryView, useGalleryView } from './viewStore'

/**
 * Round button that flips the wall between shuffled and by date. Like the
 * theme toggle, its icon, tooltip and label show what a click will do. Only
 * on the homepage.
 */
export default function SortSwitch({ className }: { className?: string }) {
  const byDate = useGalleryView() === 'row'
  // Same words as the tooltip, so screen readers and voice control match what
  // people see. No aria-pressed: next to an action label it would read as the
  // opposite.
  const label = byDate ? 'Shuffle' : 'Sort by date'
  // The icons only animate once clicked: on a ?view=date link the server
  // renders the shuffled state and hydration swaps it, which shouldn't spin.
  const [clicked, setClicked] = useState(false)
  const icon = clsx(
    'col-start-1 row-start-1 size-[18px]',
    clicked &&
      'transition-[opacity,transform] duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)] motion-reduce:transition-none',
  )

  return (
    <button
      type='button'
      onClick={() => {
        setClicked(true)
        setGalleryView(byDate ? 'grid' : 'row')
      }}
      aria-label={label}
      className={clsx(
        'group relative grid cursor-pointer place-items-center text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
        className,
      )}
    >
      <span
        aria-hidden
        className='grid size-[18px] transition-transform duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-active:scale-90 motion-reduce:transition-none'
      >
        {/* Calendar: sort by date */}
        <svg
          viewBox='0 0 24 24'
          fill='none'
          stroke='currentColor'
          strokeWidth='1.8'
          strokeLinecap='round'
          strokeLinejoin='round'
          className={clsx(
            icon,
            byDate ? 'rotate-90 scale-50 opacity-0' : 'opacity-100',
          )}
        >
          <rect x='3.5' y='5' width='17' height='15.5' rx='2.75' />
          <path d='M3.5 10h17M8 3v4M16 3v4' />
          <path
            d='M7.75 14h.01M12 14h.01M16.25 14h.01M7.75 17.25h.01M12 17.25h.01'
            strokeWidth='2.4'
          />
        </svg>
        {/* Shuffle */}
        <svg
          viewBox='0 0 24 24'
          fill='none'
          stroke='currentColor'
          strokeWidth='1.8'
          strokeLinecap='round'
          strokeLinejoin='round'
          className={clsx(
            icon,
            byDate ? 'opacity-100' : '-rotate-90 scale-50 opacity-0',
          )}
        >
          <path d='M16.5 3.5H20.5V7.5M4 19.5 20.5 3.5M20.5 16.5V20.5H16.5M14.5 14.5 20.5 20.5M4 4.5 9 9.5' />
        </svg>
      </span>
      <Tooltip>{label}</Tooltip>
    </button>
  )
}
