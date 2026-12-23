# Eisbach Callin

The website of Eisbach Callin, an underground dance party in Munich since 2010.
Built with [Next.js](https://nextjs.org/) (App Router).

## Getting started

```bash
nvm use        # Node 24
npm install
npm run dev    # http://localhost:3000
```

Other scripts: `npm run build`, `npm run lint`, `npm run typecheck`, `npm test`.

## Adding an event

Events are plain MDX files in `src/content/events/`. To add one, drop in a file
named after the date, e.g. `src/content/events/2026-10-09.mdx`. The filename is
the URL (`/2026-10-09`).

```mdx
---
date: 2026-10-09
cover: '/2026-10-09.png' # the flyer, placed in /public
back: '/2026-10-09-01.png' # optional: the flyer's back
mdxMeta:
  title: 'Eisbach Callin presents …'
  description: 'Sunny Red, Feierwerk, Hansastraße 39, Munich'
---

Optional text about the night.

<RenderDoors timeDoors='23' price='10' />
<RenderLocation
  venueName='Sunny Red'
  address='Feierwerk Hansastr. 39'
  city='Munich'
  mapUrl='https://goo.gl/maps/…'
/>
<RenderArtists artists={[{ name: 'Miso' }, { name: 'Noise Colors' }]} />
```

A flyer printed on both sides can add its `back` (one, at most). The wall only
ever shows the `cover`; the event page starts on it too and gets an "Other side"
button that turns the flyer over. Zoom shows whichever side is up.

The frontmatter is checked when the site builds (`src/lib/events.ts`); a missing
or misspelled field fails the build with a message naming the file. The MDX body
can use `RenderDoors`, `RenderLocation`, `RenderArtists`, `RenderLinks` and
`Image` (see `src/components/RenderMDX.tsx`).

## The homepage gallery

The homepage is an endless wall of flyers (`src/components/gallery/`). The next
event sits in the middle (or the latest one while nothing is announced, plus a
googly-eyed "we're cooking something" tile next to it). Everything else is
shuffled once per visit, and dragging far enough in any direction wraps back
around. Tiles for About and Camp live on the wall too, with floating markers
pointing at them. "By date" lines the flyers up newest → oldest, left to right.

It is drawn with WebGL (the wall wrapped round a ball in the vertex shader),
with a plain grid as fallback and a hidden list of links for keyboard and
screen-reader users.

- `math.ts`: lens, wrap-around grid, shuffle, snapping (unit tested in `math.test.ts`)
- `engine.ts`: camera, input, springs, transitions, markers, the googly eyes
- `renderer.ts`: WebGL drawing (shaders)
- `textures.ts`: loads flyers at the size they're shown via the Next.js image optimizer
- `specials.ts`: paints the About / Camp / "what's next" tiles
- `aboutLive.ts`, `aboutTile.ts`: the About tile's live mini character select

The homepage re-renders hourly, so the centre flyer rolls over to the next event
without a redeploy. `/past` redirects to the homepage.

## Look and feel

Colours are theme tokens (RGB channels in `src/app/globals.css`, used through
Tailwind as `paper`, `surface`, `ink`, `muted`, `accent` and `on-accent`),
switched by `[data-theme]` for light and dark. Type is Instrument
Sans for text, Inter (`font-display`, bold and tightly tracked) for titles,
and Geist Mono only for dates, times and prices. Flyers and photos keep sharp
corners and have no border (a soft resting shadow sets them off the paper).
UI elements are rounded.
