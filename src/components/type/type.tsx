import clsx from 'clsx'
import type { ComponentPropsWithoutRef, ReactNode } from 'react'

/**
 * The site's type system, taken from the event page's info column and shared
 * by the event, about and camp pages (and the 404), so their text reads as
 * one family wherever it sits.
 *
 * Faces: Instrument Sans for reading, Inter (`font-display`, bold, tight) for
 * titles and big names, Geist Mono for dates and numbers. Colours: ink for
 * what you read, ink/85 for running text, muted for labels and meta, accent
 * only for links, stickers and the closing line.
 *
 * Scale (px): 11 micro · 12 meta and small links · 13 labels, eyebrows and
 * buttons · 14 body · 15 lead · 26 tagline · 30/34 and 36/44 titles (phone
 * and laptop up).
 *
 * Rhythm: eyebrow → title 6px; title → lead 16px; blocks (ticket, photo,
 * sections) 20px apart; a section opens with a hairline 16px above its
 * label; label → text, paragraph → paragraph, text → buttons all 10px.
 *
 * The event write-ups (RenderMDX.tsx) get the same values through the prose
 * plugin's modifiers; their `##` headings are drawn by `type.sectionHeading`.
 *
 * Every page that sets a `PageTitle` or a `Tagline` puts
 * `displayFont.variable` on an element around it (layout/displayFont.ts),
 * except the 404, which uses the root layout's copy that isn't preloaded.
 */
export const type = {
  /** The small mono line above a title: where and when. */
  eyebrow: 'font-mono text-[13px] tabular-nums leading-5 text-muted',
  /** Page titles: size it with `titleSize` (see PageTitle). */
  title:
    'text-balance font-display font-bold leading-[0.98] tracking-[-0.035em] text-ink',
  titleLg: 'text-[2.25rem] lg:text-[2.75rem]',
  /** Long titles step down, so they stay at two or three lines. */
  titleMd: 'text-[1.875rem] lg:text-[2.125rem]',
  // Lead and body text wrap "pretty": no word left alone on the last line.
  /** The intro under a title. */
  lead: 'text-pretty text-[15px] leading-relaxed text-ink/85',
  /** Running text. */
  body: 'text-pretty text-sm leading-relaxed text-ink/85',
  /** Secondary text: a subtitle, a note. */
  muted: 'text-pretty text-sm leading-relaxed text-muted',
  /** Small facts: "Doors", an address. */
  meta: 'text-xs text-muted',
  /** A section's small label ("Lineup", "Say hi"). */
  label: 'text-[13px] font-semibold leading-5 tracking-normal text-muted',
  /** A section: a hairline, then the label. */
  section: 'mt-5 border-t border-ink/10 pt-4',
  /** The label as a write-up's `##` heading: the hairline sits on it. */
  sectionHeading:
    'clear-both mb-2.5 mt-5 border-t border-ink/10 pt-4 text-[13px] font-semibold leading-5 tracking-normal text-muted',
  /** The closing line in accent: "Don’t act like a clown, dance like one." */
  tagline:
    'text-balance font-display text-[1.625rem] font-bold leading-[0.98] tracking-[-0.03em] text-accent',
  /** Slapped on like on a flyer: "Next up", the about photo's tagline. */
  sticker:
    'inline-flex rotate-[-3deg] rounded-full bg-accent px-2.5 py-0.5 text-xs font-semibold text-on-accent shadow-[0_6px_16px_-6px_rgb(0_0_0/0.4)] transition-transform duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:rotate-[4deg] hover:scale-105 motion-reduce:transition-none',
} as const

const BOUNCY = 'duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)]'

/** Inter is wide: past 40 characters a title takes the smaller size. */
export const titleSize = (text: string) => (text.length > 40 ? 'md' : 'lg')

/**
 * Buttons and links shaped as pills. `md` for a page's actions (Email us, Add
 * to calendar), `sm` for links inside a block (Map, a write-up's links).
 * Solid is the one main action; outline the rest.
 */
export function pill({
  size = 'md',
  tone = 'outline',
}: { size?: 'sm' | 'md'; tone?: 'solid' | 'outline' } = {}) {
  return clsx(
    'group inline-flex shrink-0 items-center rounded-full font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent motion-reduce:transition-none',
    BOUNCY,
    size === 'md'
      ? 'min-h-9 gap-1.5 px-3.5 py-1.5 text-[13px]'
      : 'min-h-8 gap-1 px-3 py-1 text-xs',
    tone === 'solid'
      ? 'bg-ink text-paper hover:-translate-y-0.5 hover:-rotate-1'
      : 'border border-ink/15 text-ink hover:bg-ink/[0.06]',
  )
}

/** The ↗ after a link that leaves the site; it hops when its pill is hovered. */
export function ExternalArrow() {
  return (
    <>
      <span
        aria-hidden
        className={clsx(
          'text-accent transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 motion-reduce:transition-none',
          BOUNCY,
        )}
      >
        ↗
      </span>
      <span className='sr-only'> (opens in a new tab)</span>
    </>
  )
}

export function MailIcon({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox='0 0 20 20'
      fill='none'
      stroke='currentColor'
      strokeWidth={1.6}
      strokeLinecap='round'
      strokeLinejoin='round'
      className={clsx('size-4', className)}
    >
      <rect x='2.5' y='4.5' width='15' height='11' rx='2' />
      <path d='m3 5.5 7 5.5 7-5.5' />
    </svg>
  )
}

type Props = { children: ReactNode; className?: string }

export function Eyebrow({ children, className }: Props) {
  return <p className={clsx(type.eyebrow, className)}>{children}</p>
}

/**
 * The page's h1. A plain-text title picks its size by length (`titleSize`);
 * pass `size` for anything else.
 */
export function PageTitle({
  children,
  size,
  className,
}: Props & { size?: 'md' | 'lg' }) {
  const s = size ?? (typeof children === 'string' ? titleSize(children) : 'lg')
  return (
    <h1
      className={clsx(
        type.title,
        s === 'md' ? type.titleMd : type.titleLg,
        className,
      )}
    >
      {children}
    </h1>
  )
}

/** Eyebrow, title, and an optional line under the title (a subtitle). */
export function PageHeader({
  eyebrow,
  title,
  size,
  children,
  className,
}: {
  eyebrow?: ReactNode
  title: ReactNode
  size?: 'md' | 'lg'
  children?: ReactNode
  className?: string
}) {
  return (
    <header className={className}>
      {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
      <PageTitle size={size} className={eyebrow ? 'mt-1.5' : undefined}>
        {title}
      </PageTitle>
      {children}
    </header>
  )
}

export function Lead({ children, className }: Props) {
  return <p className={clsx(type.lead, 'mt-4', className)}>{children}</p>
}

export function Body({
  children,
  className,
  muted,
}: Props & { muted?: boolean }) {
  return (
    <p className={clsx(muted ? type.muted : type.body, className)}>
      {children}
    </p>
  )
}

export function SectionLabel({ children, className }: Props) {
  return <h2 className={clsx(type.label, className)}>{children}</h2>
}

/** A hairline, a small label, then its text and buttons, 10px apart. */
export function Section({
  label,
  children,
  className,
  ...rest
}: Props & { label: ReactNode } & Omit<
    ComponentPropsWithoutRef<'section'>,
    'children' | 'className'
  >) {
  return (
    <section className={clsx(type.section, className)} {...rest}>
      <SectionLabel>{label}</SectionLabel>
      <div className='mt-2.5 space-y-2.5'>{children}</div>
    </section>
  )
}

export function Tagline({ children, className }: Props) {
  return <p className={clsx(type.tagline, className)}>{children}</p>
}

/** A row of pills. */
export function Actions({ children, className }: Props) {
  return (
    <div className={clsx('flex flex-wrap gap-2', className)}>{children}</div>
  )
}
