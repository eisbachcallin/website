import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, it } from 'node:test'
import {
  formatPrice,
  formatTime,
  locationFromDescription,
  readEventFacts,
  removeEmptySections,
} from './facts.ts'
import { buildIcs } from './ics.ts'

const EVENTS_DIR = path.join(process.cwd(), 'src', 'content', 'events')

function readBody(file: string) {
  const source = readFileSync(path.join(EVENTS_DIR, file), 'utf8')
  return source.replace(/^---\n[\s\S]*?\n---\n?/, '')
}

describe('readEventFacts', () => {
  it('lifts doors and venue out of every event file', () => {
    for (const file of readdirSync(EVENTS_DIR).filter((f) =>
      f.endsWith('.mdx'),
    )) {
      const body = readBody(file)
      const facts = readEventFacts(
        body,
        'Sunny Red, Feierwerk, Hansastraße 39, Munich',
      )
      assert.ok(facts.location, `${file}: no venue`)
      if (body.includes('<RenderDoors')) {
        assert.ok(facts.doors, `${file}: doors not read`)
        assert.ok(!facts.body.includes('<RenderDoors'), file)
        assert.ok(!/^## Time/m.test(facts.body), `${file}: empty Time left`)
      }
      if (body.includes('<RenderLocation')) {
        assert.equal(facts.location.venueName, 'Sunny Red', file)
        assert.ok(!facts.body.includes('<RenderLocation'), file)
        assert.ok(
          !/^## Location/m.test(facts.body),
          `${file}: empty Location left`,
        )
      }
      // Lineups stay in the write-up.
      if (body.includes('<RenderArtists')) {
        assert.ok(facts.body.includes('<RenderArtists'), file)
      }
    }
  })

  it('reads the early-bird price', () => {
    const facts = readEventFacts(
      `Hi\n\n## Time\n\n<RenderDoors\n  timeDoors='23'\n  price="12"\n  before={{ timeBefore: '24', priceBefore: '8' }}\n/>\n\n## Lineup\n\nx`,
      '',
    )
    assert.deepEqual(facts.doors, {
      timeDoors: '23',
      price: '12',
      before: { timeBefore: '24', priceBefore: '8' },
    })
    assert.equal(facts.body, 'Hi\n\n## Lineup\n\nx')
  })

  it('leaves tags it cannot fully read in place', () => {
    const body = `<RenderDoors timeDoors='23' price={price} />`
    const facts = readEventFacts(body, '')
    assert.equal(facts.doors, undefined)
    assert.equal(facts.body, body)
  })
})

describe('helpers', () => {
  it('splits an address description', () => {
    assert.deepEqual(
      locationFromDescription('Milla Club, Holzstraße 28, Munich'),
      {
        venueName: 'Milla Club',
        address: 'Holzstraße 28',
        city: 'Munich',
        mapUrl:
          'https://www.google.com/maps/search/?api=1&query=Milla%20Club%2C%20Holzstra%C3%9Fe%2028%2C%20Munich',
      },
    )
    assert.equal(locationFromDescription('Just a party'), undefined)
  })

  it('drops headings with nothing under them', () => {
    assert.equal(
      removeEmptySections('Intro\n\n## A\n\n## B\n\nText\n\n## C\n'),
      'Intro\n\n## B\n\nText',
    )
  })

  it('formats doors and prices', () => {
    assert.equal(formatTime('23'), '23:00')
    assert.equal(formatTime('24'), '00:00')
    assert.equal(formatTime('22:30'), '22:30')
    assert.deepEqual(formatPrice('12'), { label: '12€', numeric: true })
    assert.deepEqual(formatPrice('Pay what you want '), {
      label: 'Pay what you want',
      numeric: false,
    })
  })
})

describe('buildIcs', () => {
  it('starts at doors in Munich time and runs past midnight', () => {
    const ics = buildIcs({
      slug: '2026-06-12',
      date: '2026-06-12T00:00:00.000Z',
      title: 'Eisbach Callin Sommerfest',
      doors: { timeDoors: '22', price: '10' },
      location: {
        venueName: 'Sunny Red',
        address: 'Feierwerk Hansastr. 39',
        city: 'Munich',
        mapUrl: '',
      },
      url: 'https://example.com/2026-06-12',
    })
    assert.match(ics, /DTSTART;TZID=Europe\/Berlin:20260612T220000\r\n/)
    assert.match(ics, /DTEND;TZID=Europe\/Berlin:20260613T040000\r\n/)
    assert.match(ics, /LOCATION:Sunny Red\\, Feierwerk Hansastr\. 39\\, Munich/)
    assert.match(ics, /TZID:Europe\/Berlin/)
    for (const line of ics.split('\r\n')) {
      assert.ok(new TextEncoder().encode(line).length <= 75, line)
    }
  })

  it('is an all-day entry without doors', () => {
    const ics = buildIcs({
      slug: '2026-12-31',
      date: '2026-12-31T00:00:00.000Z',
      title: 'Party',
    })
    assert.match(ics, /DTSTART;VALUE=DATE:20261231\r\n/)
    assert.match(ics, /DTEND;VALUE=DATE:20270101\r\n/)
    assert.match(ics, /SUMMARY:Eisbach Callin · Party/)
  })
})
