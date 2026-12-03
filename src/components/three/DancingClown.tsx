'use client'

import { useMotionPaused } from '@/lib/motion'
import clsx from 'clsx'
import Image from 'next/image'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { ClownStage } from './clown/stage'

type Status = 'loading' | 'ready' | 'fallback'

const REDUCED = '(prefers-reduced-motion: reduce)'
const bounce = 'ease-[cubic-bezier(0.34,1.56,0.64,1)]'

/** Asks for a throwaway WebGL 2 context (and hands it straight back). */
function hasWebGL2() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2')
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
    return !!gl
  } catch {
    return false
  }
}

function subscribeReduced(onChange: () => void) {
  const media = window.matchMedia(REDUCED)
  media.addEventListener('change', onChange)
  return () => media.removeEventListener('change', onChange)
}

/**
 * A toon clown dancing on a transparent WebGL canvas. three.js is imported
 * only once this mounts; until then a red nose holds its spot, and without
 * WebGL the old photo of a dancing clown steps in.
 */
export default function DancingClown({ className }: { className?: string }) {
  const hostRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<ClownStage | null>(null)
  const [status, setStatus] = useState<Status>('loading')
  const [poked, setPoked] = useState(false)
  const reduced = useSyncExternalStore(
    subscribeReduced,
    () => window.matchMedia(REDUCED).matches,
    () => false,
  )
  /** Motion paused: the clown stands still (clown/stage.ts) and pokes do nothing. */
  const paused = useMotionPaused()

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    let cancelled = false
    // No WebGL 2: skip downloading three.js altogether.
    const load = hasWebGL2()
      ? import('./clown/stage')
      : Promise.reject(new Error('WebGL 2 is not available'))
    load
      .then(({ createClownStage }) => {
        if (cancelled) return
        stageRef.current = createClownStage(host, {
          onReady: () => !cancelled && setStatus('ready'),
          onLost: () => !cancelled && setStatus('fallback'),
        })
      })
      .catch(() => {
        if (!cancelled) setStatus('fallback')
      })
    return () => {
      cancelled = true
      stageRef.current?.dispose()
      stageRef.current = null
    }
  }, [])

  if (status === 'fallback') {
    return (
      <div className={clsx('mb-7', className)}>
        <Image
          src='/error/404.jpg'
          loading='eager'
          width={1200}
          height={800}
          sizes='(min-width: 1328px) 681px, (min-width: 1024px) calc(58.33vw - 65px), (min-width: 640px) calc(100vw - 48px), calc(100vw - 32px)'
          alt='A clown in a red suit dancing down a long flight of stairs'
          className={clsx(
            'block h-auto w-full rotate-[1.5deg] border border-frame bg-ink/[0.06] shadow-[0_24px_50px_-28px_rgb(0_0_0/0.6)] transition-transform duration-500 hover:rotate-0 motion-reduce:transition-none',
            bounce,
          )}
        />
      </div>
    )
  }

  const ready = status === 'ready'

  return (
    <div className={clsx('relative aspect-square w-full', className)}>
      {/* The nose arrives first, right where the clown's will be. */}
      <span
        aria-hidden
        className={clsx(
          'pointer-events-none absolute left-1/2 top-[38%] size-[6%] -translate-x-1/2 -translate-y-1/2 transition-opacity duration-300',
          ready && 'opacity-0',
        )}
      >
        <span
          className={clsx(
            'block size-full rounded-full bg-[#ff3b30] shadow-[inset_-4px_-5px_0_rgb(0_0_0/0.14)]',
            !paused && 'motion-safe:animate-bounce',
          )}
        />
      </span>

      <button
        type='button'
        aria-label={
          paused
            ? 'A clown on the dance floor, holding still while motion is paused.'
            : reduced
              ? 'A clown standing on the dance floor. Poke it to say hi.'
              : 'A clown dancing. Poke it for a spin.'
        }
        onClick={() => {
          stageRef.current?.poke()
          setPoked(true)
        }}
        className={clsx(
          'absolute inset-0 block size-full cursor-pointer rounded-3xl transition-opacity duration-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
          ready ? 'opacity-100' : 'opacity-0',
        )}
      >
        <div ref={hostRef} className='size-full' />
      </button>

      <span
        aria-hidden
        className={clsx(
          'pointer-events-none absolute left-0 top-0 inline-flex rotate-[-4deg] rounded-full border border-ink/10 bg-surface px-3 py-1 text-sm font-medium text-muted shadow-sm transition duration-500 sm:left-4 sm:top-6',
          bounce,
          ready && !poked && !paused
            ? 'scale-100 opacity-100'
            : 'scale-75 opacity-0 motion-reduce:scale-100',
        )}
      >
        {reduced ? 'Poke to say hi' : 'Poke for a spin ↻'}
      </span>
    </div>
  )
}
