'use client'

import { isUpcoming } from '@/lib/upcoming'
import clsx from 'clsx'
import { useSyncExternalStore } from 'react'

const noop = () => () => {}

/**
 * "Next up" sticker. Event pages are built once, so whether a party is still
 * ahead is decided in the browser, on the visitor's date, not the build's.
 */
export default function UpcomingSticker({
  date,
  className,
}: {
  date: string
  className?: string
}) {
  const upcoming = useSyncExternalStore(
    noop,
    () => isUpcoming({ date }, new Date()),
    () => false,
  )
  if (!upcoming) return null
  return (
    <span
      className={clsx(
        'inline-flex rotate-[-3deg] animate-[sticker-in_0.6s_cubic-bezier(0.34,1.56,0.64,1)] rounded-full bg-accent px-2.5 py-0.5 text-xs font-semibold text-on-accent shadow-[0_6px_16px_-6px_rgb(0_0_0/0.35)] transition-transform duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:rotate-[4deg] hover:scale-105 motion-reduce:animate-none motion-reduce:transition-none',
        className,
      )}
    >
      Next up
    </span>
  )
}
