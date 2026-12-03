'use client'

import { isUpcoming } from '@/lib/upcoming'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { buildIcs, icsDataUrl, type CalendarEvent } from './ics'

const noop = () => () => {}

const pill =
  'inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-medium transition duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent motion-reduce:transition-none'

/**
 * "Add to calendar" and "Share", for parties still ahead. Like the sticker,
 * that's decided on the visitor's date, so nothing renders on the server.
 */
export default function TicketActions({
  event,
  shareText,
}: {
  event: Omit<CalendarEvent, 'url'>
  shareText: string
}) {
  const upcoming = useSyncExternalStore(
    noop,
    () => isUpcoming(event, new Date()),
    () => false,
  )
  const pageUrl = useSyncExternalStore(
    noop,
    () => window.location.href.split('#')[0],
    () => '',
  )
  const [copied, setCopied] = useState(false)
  const timer = useRef<number>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])

  if (!upcoming) return null

  const calendarHref = icsDataUrl(buildIcs({ ...event, url: pageUrl }))

  async function share() {
    const data = { title: `${event.title} · Eisbach Callin`, text: shareText }
    if (navigator.share) {
      try {
        await navigator.share({ ...data, url: pageUrl })
        return
      } catch (error) {
        // Closing the share sheet is not a failure.
        if (error instanceof DOMException && error.name === 'AbortError') return
      }
    }
    try {
      await navigator.clipboard.writeText(pageUrl)
      setCopied(true)
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => setCopied(false), 2200)
    } catch {
      window.prompt('Copy the link to this party:', pageUrl)
    }
  }

  return (
    <div className='mt-3 flex flex-wrap gap-2'>
      <a
        href={calendarHref}
        download={`eisbach-callin-${event.slug}.ics`}
        className={`${pill} bg-ink text-paper hover:-translate-y-0.5 hover:-rotate-1`}
      >
        <svg
          viewBox='0 0 20 20'
          aria-hidden
          className='size-4'
          fill='none'
          stroke='currentColor'
          strokeWidth='1.7'
          strokeLinecap='round'
        >
          <rect x='3' y='4.5' width='14' height='12.5' rx='3' />
          <path d='M3 8.5h14M7 2.75v3.5M13 2.75v3.5M10 11v4M8 13h4' />
        </svg>
        Add to calendar
      </a>
      <button
        type='button'
        onClick={share}
        className={`${pill} cursor-pointer border border-ink/15 hover:bg-ink/[0.06]`}
      >
        <svg
          viewBox='0 0 20 20'
          aria-hidden
          className='size-4'
          fill='none'
          stroke='currentColor'
          strokeWidth='1.7'
          strokeLinecap='round'
          strokeLinejoin='round'
        >
          {copied ? (
            <path d='m4.5 10.5 3.5 3.5 7.5-8' />
          ) : (
            <path d='M10 12.5V3m0 0L6.5 6.5M10 3l3.5 3.5M5.5 9.5H5a2 2 0 0 0-2 2V15a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3.5a2 2 0 0 0-2-2h-.5' />
          )}
        </svg>
        <span aria-live='polite'>{copied ? 'Link copied' : 'Share'}</span>
      </button>
    </div>
  )
}
