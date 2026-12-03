import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { cache } from 'react'
import { getFrontmatter } from 'next-mdx-remote-client/utils'
import { z } from 'zod'
import { isUpcoming } from './upcoming'

/**
 * Events are plain MDX files in `src/content/events`.
 * Drop a new `YYYY-MM-DD.mdx` in there with the frontmatter below and it shows up
 * everywhere: the filename is the URL slug.
 */
const EVENTS_DIR = path.join(process.cwd(), 'src', 'content', 'events')

export const eventFrontmatterSchema = z.object({
  // `date: 2026-06-12` (unquoted YAML) arrives as a string; normalise to an ISO timestamp.
  date: z.coerce.date().transform((d) => d.toISOString()),
  // Path of the flyer inside /public, e.g. '/2026-06-12.png'
  cover: z.string().startsWith('/'),
  mdxMeta: z.object({
    title: z.string().min(1),
    description: z.string().min(1),
  }),
})

export type EventFrontmatter = z.output<typeof eventFrontmatterSchema>

export type Event = EventFrontmatter & {
  /** Filename without extension, e.g. `2026-06-12`. Also the URL: `/2026-06-12`. */
  slug: string
  /** MDX source with the frontmatter stripped. */
  body: string
}

async function readEvent(file: string): Promise<Event> {
  const source = await readFile(path.join(EVENTS_DIR, file), 'utf8')
  const { frontmatter, strippedSource } = getFrontmatter(source)
  const parsed = eventFrontmatterSchema.safeParse(frontmatter)
  if (!parsed.success) {
    throw new Error(
      `Invalid frontmatter in src/content/events/${file}\n${z.prettifyError(parsed.error)}`,
    )
  }
  return {
    ...parsed.data,
    slug: file.replace(/\.mdx$/, ''),
    body: strippedSource,
  }
}

/** All events, newest first. */
export const getAllEvents = cache(async (): Promise<Event[]> => {
  const files = (await readdir(EVENTS_DIR)).filter((f) => f.endsWith('.mdx'))
  const events = await Promise.all(files.map(readEvent))
  return events.sort((a, b) => b.date.localeCompare(a.date))
})

export async function getEventBySlug(slug: string): Promise<Event | undefined> {
  return (await getAllEvents()).find((event) => event.slug === slug)
}

export { isUpcoming } from './upcoming'

/** Upcoming events (soonest first) and past events (newest first). */
export async function getEventsSplit(now: Date) {
  const all = await getAllEvents()
  const futureEvents = all.filter((e) => isUpcoming(e, now)).reverse()
  const pastEvents = all.filter((e) => !isUpcoming(e, now))
  return { futureEvents, pastEvents }
}

/**
 * The event the homepage centres on: the next upcoming one,
 * or the most recent one while nothing is scheduled.
 */
export async function getFeaturedEvent(now: Date): Promise<Event | undefined> {
  const { futureEvents, pastEvents } = await getEventsSplit(now)
  return futureEvents[0] ?? pastEvents[0]
}
