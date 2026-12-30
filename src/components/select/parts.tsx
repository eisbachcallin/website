import type { Resident, ResidentLink, ResidentStat } from '@/config/residents'
import clsx from 'clsx'
import Link from 'next/link'
import type { CSSProperties } from 'react'
import { nameLayers, nameLines, nameSizeEm } from './nameStyles'
import styles from './select.module.css'
import type { CharacterId } from './types'

export const pad2 = (n: number) => String(n).padStart(2, '0')

/** Low stats are cool cyan, high ones hot magenta: the flyer's colours as a power meter. */
const SEGMENT_COLOURS = [
  '#5ff8ff',
  '#6fe2ff',
  '#82ccff',
  '#96b4ff',
  '#a99cff',
  '#bb84ff',
  '#cc6cff',
  '#dc56f6',
  '#ee46e6',
  '#ff3dd2',
]

/** Ten slanted blocks per stat; filled ones pop in one after the other. */
export function StatBars({
  stats,
  animate,
}: {
  stats: ResidentStat[]
  animate: boolean
}) {
  return (
    <dl className='grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3.5 gap-y-2'>
      {stats.map((stat, row) => (
        <div key={stat.label} className='contents'>
          <dt className={clsx(styles.tech, 'text-[10.5px] leading-none')}>
            {stat.label}
          </dt>
          <dd className='flex items-center gap-3'>
            <span aria-hidden className={clsx(styles.bar, 'flex-1')}>
              {SEGMENT_COLOURS.map((colour, i) => {
                const on = i < stat.value
                return (
                  <span
                    key={i}
                    className={clsx(styles.seg, on && styles.segOn)}
                    style={
                      on
                        ? ({
                            '--seg': colour,
                            animationDelay: animate
                              ? `${row * 70 + i * 30}ms`
                              : undefined,
                          } as CSSProperties)
                        : undefined
                    }
                  />
                )
              })}
            </span>
            <span
              className={clsx(
                styles.num,
                'w-[2.6ch] text-right text-[15px] leading-none',
              )}
            >
              {stat.value}
              <span className='sr-only'> out of 10</span>
            </span>
          </dd>
        </div>
      ))}
    </dl>
  )
}

/** Cuneiform signs standing in for a–z (in the font subset in `fonts.ts`). */
const CUNEIFORM = [
  0x12000, 0x12040, 0x12157, 0x12055, 0x1208a, 0x1227a, 0x120b5, 0x12129,
  0x1213f, 0x12100, 0x121a0, 0x121f7, 0x12220, 0x1223e, 0x1202d, 0x1204d,
  0x121aa, 0x1228f, 0x12293, 0x122eb, 0x1230b, 0x1222c, 0x12038, 0x1235d,
  0x12079, 0x1236a,
]

const toCuneiform = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z ]/g, '')
    .replace(/[a-z]/g, (c) =>
      String.fromCodePoint(CUNEIFORM[c.charCodeAt(0) - 97]),
    )

/** The resident's bio; in alien script for some, with English for screen readers. */
export function Bio({ resident }: { resident: Resident }) {
  if (resident.script === 'cuneiform') {
    return (
      <p className='text-[22px] leading-normal text-white/90 [word-spacing:0.3em]'>
        <span aria-hidden className='font-[family-name:var(--font-cuneiform)]'>
          {toCuneiform(resident.description)}
        </span>
        <span className='sr-only'>{resident.description}</span>
      </p>
    )
  }
  return (
    <p className='font-sans text-[14px] leading-relaxed text-white/90'>
      {resident.description}
    </p>
  )
}

/** The resident's links as chunky menu buttons. */
export function LinkChips({
  links,
  hidden = false,
}: {
  links?: ResidentLink[]
  /** In the screen-reader-only list: reachable by reading, not by Tab. */
  hidden?: boolean
}) {
  if (!links?.length) return null
  // Snug enough that two fit side by side in the narrowest panel (270px).
  const chip = clsx(
    styles.chip,
    'inline-flex min-h-9 items-center gap-1 px-2.5 text-[10.5px] [@media(pointer:coarse)]:min-h-11',
  )
  return (
    <ul className='flex flex-wrap gap-x-1.5 gap-y-2'>
      {links.map((link) => (
        <li key={link.url}>
          {link.url.startsWith('/') ? (
            <Link
              href={link.url}
              tabIndex={hidden ? -1 : undefined}
              className={chip}
            >
              {link.platform}
              <span aria-hidden className='text-[#5ff8ff]'>
                ▶
              </span>
            </Link>
          ) : (
            <a
              href={link.url}
              target='_blank'
              rel='noopener noreferrer'
              tabIndex={hidden ? -1 : undefined}
              className={chip}
            >
              {link.platform}
              <span aria-hidden className='text-[#5ff8ff]'>
                ↗
              </span>
              <span className='sr-only'> (opens in a new tab)</span>
            </a>
          )}
        </li>
      ))}
    </ul>
  )
}

/** A stepped, pixel-art triangle. */
export function PixelArrow({ dir }: { dir: -1 | 1 }) {
  return (
    <svg
      aria-hidden
      viewBox='0 0 12 14'
      shapeRendering='crispEdges'
      className={clsx('h-6 w-5 fill-current', dir > 0 && '-scale-x-100')}
    >
      <polygon points='12,0 9,0 9,2 6,2 6,4 3,4 3,6 0,6 0,8 3,8 3,10 6,10 6,12 9,12 9,14 12,14' />
    </svg>
  )
}

/**
 * A resident's name, set the way `nameStyles.ts` says (each resident has
 * their own treatment after the flyer). Sized to fit its size container:
 * at most `width`% of its width and `height`% of its height, and `max` px.
 */
export function NameArt({
  id,
  name,
  max = 64,
  width = 66,
  height = 16,
}: {
  id: CharacterId
  name: string
  max?: number
  /** The most the name (block included) may take of the container's width, in cqi. */
  width?: number
  /** The most it may take of the container's height, in cqh. */
  height?: number
}) {
  const lines = nameLines(id, name)
  const size = nameSizeEm(id, name)
  const layers = nameLayers(id)
  const fontSize = `min(${max}px, ${(width / size.width).toFixed(2)}cqi, ${(height / size.height).toFixed(2)}cqh)`
  return (
    <span className='align-bottom' style={{ ...layers.outer, fontSize }}>
      <span style={layers.text}>
        {lines.map((line, i) => (
          <span key={i} style={layers.line}>
            {layers.copies.map((copy, j) => (
              <span key={j} style={copy}>
                {line}
              </span>
            ))}
            <span style={layers.under}>{line}</span>
            <span style={layers.over}>{line}</span>
          </span>
        ))}
      </span>
    </span>
  )
}
