'use client'

import { type } from '@/components/type/type'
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
        type.sticker,
        'animate-[sticker-in_0.6s_cubic-bezier(0.34,1.56,0.64,1)] motion-reduce:animate-none',
        className,
      )}
    >
      Next up
    </span>
  )
}
