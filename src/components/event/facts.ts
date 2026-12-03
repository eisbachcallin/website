/**
 * The facts a ticket needs (doors, price, venue), read from an event's MDX
 * before it is rendered. Pure string work, so it runs at build time and in tests.
 *
 * Event files write them as `<RenderDoors … />` and `<RenderLocation … />`. The
 * event page lifts both onto the ticket at the top and drops them (and any
 * section left empty) from the write-up. Anything that doesn't parse cleanly
 * simply stays in the MDX and renders in place, so nothing is ever lost.
 */

export interface DoorsInfo {
  /** Hour the doors open, e.g. '23' (also '22:30'). */
  timeDoors: string
  /** Euros as a number ('12') or free text ('Pay what you want'). */
  price: string
  /** Early-bird price, e.g. `{ timeBefore: '24', priceBefore: '8' }`. */
  before?: {
    timeBefore: string
    priceBefore: string
  }
}

export interface LocationInfo {
  venueName: string
  address: string
  city: string
  mapUrl: string
}

export interface EventFacts {
  doors?: DoorsInfo
  location?: LocationInfo
  /** The MDX body without the lifted components and without empty sections. */
  body: string
}

type Attrs = Record<string, string | Record<string, string>>

const QUOTED = String.raw`'([^']*)'|"([^"]*)"`
// name='…' | name="…" | name={'…'} | name={12} | name={{ key: '…', … }}
const ATTR = new RegExp(
  String.raw`(\w+)\s*=\s*(?:${QUOTED}|\{\s*(?:${QUOTED}|(\d+(?:\.\d+)?))\s*\}|\{\{([^{}]*)\}\})`,
  'g',
)
const OBJECT_ENTRY = new RegExp(String.raw`(\w+)\s*:\s*(?:${QUOTED})\s*,?`, 'g')

/** Finds the first self-closing `<Name … />` and reads its attributes. */
function readTag(source: string, name: string) {
  const match = source.match(new RegExp(String.raw`<${name}\b([\s\S]*?)\/>`))
  if (!match) return undefined
  const attrs: Attrs = {}
  const rest = match[1].replace(
    ATTR,
    (_, key: string, s1, d1, s2, d2, num, object?: string) => {
      if (object !== undefined) {
        const entries: Record<string, string> = {}
        const leftover = object.replace(
          OBJECT_ENTRY,
          (__, k: string, s?: string, d?: string) => {
            entries[k] = s ?? d ?? ''
            return ''
          },
        )
        // Something we can't read (a variable, a nested object): give up on it.
        if (leftover.trim()) return '\0'
        attrs[key] = entries
      } else {
        attrs[key] = s1 ?? d1 ?? s2 ?? d2 ?? num ?? ''
      }
      return ''
    },
  )
  // Every attribute must have been understood, otherwise leave the tag alone.
  if (rest.trim()) return undefined
  return { tag: match[0], attrs }
}

const text = (value: Attrs[string] | undefined) =>
  typeof value === 'string' ? value : undefined

function readDoors(source: string) {
  const found = readTag(source, 'RenderDoors')
  if (!found) return undefined
  const { attrs } = found
  const timeDoors = text(attrs.timeDoors)
  const price = text(attrs.price)
  if (timeDoors === undefined || price === undefined) return undefined
  const doors: DoorsInfo = { timeDoors, price }
  if (attrs.before !== undefined) {
    if (typeof attrs.before === 'string') return undefined
    const { timeBefore, priceBefore } = attrs.before
    if (timeBefore === undefined || priceBefore === undefined) return undefined
    doors.before = { timeBefore, priceBefore }
  }
  return { tag: found.tag, doors }
}

function readLocation(source: string) {
  const found = readTag(source, 'RenderLocation')
  if (!found) return undefined
  const { attrs } = found
  const venueName = text(attrs.venueName)
  const address = text(attrs.address)
  const city = text(attrs.city)
  const mapUrl = text(attrs.mapUrl)
  if (!venueName || address === undefined || city === undefined || !mapUrl) {
    return undefined
  }
  return { tag: found.tag, location: { venueName, address, city, mapUrl } }
}

/** Google Maps search link, for venues that only come with an address. */
export function mapSearchUrl(query: string) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`
}

/**
 * Every event's description is its address ('Sunny Red, Feierwerk,
 * Hansastraße 39, Munich'): venue first, city last. Good enough for a ticket
 * when the MDX has no `<RenderLocation>`.
 */
export function locationFromDescription(
  description: string,
): LocationInfo | undefined {
  const parts = description
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
  if (parts.length < 2 || parts.length > 5) return undefined
  if (parts.some((part) => part.length > 48)) return undefined
  const [venueName, ...rest] = parts
  const city = rest.pop() ?? ''
  return {
    venueName,
    address: rest.join(', '),
    city,
    mapUrl: mapSearchUrl(parts.join(', ')),
  }
}

/** Drops `## Heading` sections with nothing under them. */
export function removeEmptySections(source: string) {
  return source
    .split(/^(?=## )/m)
    .filter((part) => !/^## [^\n]*\s*$/.test(part))
    .join('')
    .trim()
}

export function readEventFacts(body: string, description: string): EventFacts {
  let rest = body
  const doors = readDoors(rest)
  if (doors) rest = rest.replace(doors.tag, '')
  const location = readLocation(rest)
  if (location) rest = rest.replace(location.tag, '')
  return {
    doors: doors?.doors,
    location: location?.location ?? locationFromDescription(description),
    body: removeEmptySections(rest),
  }
}

/** '23' → { hours: 23, minutes: 0 }, '22:30' → { 22, 30 }; anything else → undefined. */
export function parseTime(value: string) {
  const match = value.trim().match(/^(\d{1,2})(?:[:.h](\d{2}))?h?$/)
  if (!match) return undefined
  const hours = Number(match[1])
  const minutes = Number(match[2] ?? 0)
  if (hours > 24 || minutes > 59) return undefined
  return { hours, minutes }
}

/** '23' → '23:00', '24' → '00:00'; free text stays as it is. */
export function formatTime(value: string) {
  const time = parseTime(value)
  if (!time) return value.trim()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(time.hours % 24)}:${pad(time.minutes)}`
}

/** Early-bird deadline: '24' reads better as midnight. */
export function formatDeadline(value: string) {
  const time = parseTime(value)
  return time && time.hours % 24 === 0 && time.minutes === 0
    ? 'midnight'
    : formatTime(value)
}

/** '12' → '12€'; 'Pay what you want' stays text. */
export function formatPrice(value: string) {
  const price = value.trim()
  const numeric = /^\d+(?:[.,]\d+)?$/.test(price)
  return { label: numeric ? `${price}€` : price, numeric }
}
