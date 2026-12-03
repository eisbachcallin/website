import {
  formatDeadline,
  formatPrice,
  formatTime,
  parseTime,
  type DoorsInfo,
  type LocationInfo,
} from './facts.ts'

/** Parties run late: a calendar entry lasts this long after doors. */
const PARTY_HOURS = 6

// Munich's rules (CET/CEST) so every calendar app gets the doors time right.
const BERLIN = [
  'BEGIN:VTIMEZONE',
  'TZID:Europe/Berlin',
  'BEGIN:DAYLIGHT',
  'TZOFFSETFROM:+0100',
  'TZOFFSETTO:+0200',
  'TZNAME:CEST',
  'DTSTART:19700329T020000',
  'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU',
  'END:DAYLIGHT',
  'BEGIN:STANDARD',
  'TZOFFSETFROM:+0200',
  'TZOFFSETTO:+0100',
  'TZNAME:CET',
  'DTSTART:19701025T030000',
  'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU',
  'END:STANDARD',
  'END:VTIMEZONE',
]

export interface CalendarEvent {
  /** e.g. '2026-06-12', also the URL path. */
  slug: string
  /** ISO timestamp at UTC midnight of the party's day. */
  date: string
  title: string
  doors?: DoorsInfo
  location?: LocationInfo
  /** Absolute link back to the event page. */
  url?: string
}

const pad = (n: number, size = 2) => String(n).padStart(size, '0')

/** Wall-clock time in Munich: the day plus hours, rolling over midnight. */
function localStamp(day: string, hours = 0, minutes = 0) {
  const [y, m, d] = day.split('-').map(Number)
  const t = new Date(Date.UTC(y, m - 1, d, hours, minutes))
  return (
    `${t.getUTCFullYear()}${pad(t.getUTCMonth() + 1)}${pad(t.getUTCDate())}` +
    `T${pad(t.getUTCHours())}${pad(t.getUTCMinutes())}00`
  )
}

/** RFC 5545 TEXT escaping. */
const escape = (value: string) =>
  value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n')

/** Folds lines longer than 75 octets (UTF-8 aware). */
function fold(line: string) {
  const encoder = new TextEncoder()
  const out: string[] = []
  let current = ''
  let size = 0
  for (const char of line) {
    const bytes = encoder.encode(char).length
    // Continuation lines start with a space, which counts too.
    if (size + bytes > (out.length ? 74 : 75)) {
      out.push(current)
      current = ''
      size = 0
    }
    current += char
    size += bytes
  }
  out.push(current)
  return out.join('\r\n ')
}

/** Doors and price as one line, e.g. 'Doors 23:00 · 12€ (8€ before midnight)'. */
export function doorsSummary(doors: DoorsInfo) {
  let summary = `Doors ${formatTime(doors.timeDoors)} · ${formatPrice(doors.price).label}`
  if (doors.before) {
    summary += ` (${formatPrice(doors.before.priceBefore).label} before ${formatDeadline(doors.before.timeBefore)})`
  }
  return summary
}

/** A single-event iCalendar file. Timed from doors when known, all day otherwise. */
export function buildIcs(event: CalendarEvent) {
  const day = event.date.slice(0, 10)
  const doors = event.doors && parseTime(event.doors.timeDoors)

  const when = doors
    ? [
        `DTSTART;TZID=Europe/Berlin:${localStamp(day, doors.hours, doors.minutes)}`,
        `DTEND;TZID=Europe/Berlin:${localStamp(day, doors.hours + PARTY_HOURS, doors.minutes)}`,
      ]
    : [
        `DTSTART;VALUE=DATE:${localStamp(day).slice(0, 8)}`,
        `DTEND;VALUE=DATE:${localStamp(day, 24).slice(0, 8)}`,
      ]

  const summary = /eisbach callin/i.test(event.title)
    ? event.title
    : `Eisbach Callin · ${event.title}`

  const where = event.location
    ? [event.location.venueName, event.location.address, event.location.city]
        .filter(Boolean)
        .join(', ')
    : undefined

  const description = [
    event.doors && doorsSummary(event.doors),
    'Don’t act like a clown, dance like one.',
    event.url,
  ]
    .filter(Boolean)
    .join('\n')

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Eisbach Callin//Events//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    ...(doors ? BERLIN : []),
    'BEGIN:VEVENT',
    `UID:${event.slug}@eisbachcallin.com`,
    `DTSTAMP:${localStamp(day)}Z`,
    ...when,
    `SUMMARY:${escape(summary)}`,
    ...(where ? [`LOCATION:${escape(where)}`] : []),
    `DESCRIPTION:${escape(description)}`,
    ...(event.url ? [`URL:${event.url}`] : []),
    'END:VEVENT',
    'END:VCALENDAR',
  ]
  return lines.map(fold).join('\r\n') + '\r\n'
}

/** The .ics file as a link target, so "Add to calendar" is a plain download. */
export function icsDataUrl(ics: string) {
  return `data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}`
}
