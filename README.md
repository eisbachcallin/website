# Eisbach Callin

Simple website for Eisbach Callin, an underground rave in Munich since 2010.
Built with Next.js.

## Run it

```bash
nvm use        # Node 24
npm install
npm run dev    # http://localhost:3000
```

Before pushing: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`.

## Add an event

1. Put the flyer in `public/`, e.g. `public/2026-10-09.png`.
2. Add `src/content/events/2026-10-09.mdx`. The filename is the URL (`/2026-10-09`).

```mdx
---
date: 2026-10-09
cover: '/2026-10-09.png'
back: '/2026-10-09-01.png' # optional: the flyer's back side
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

The build fails with a message if a frontmatter field is missing or wrong
(`src/lib/events.ts`).

## Where things live

- `src/app/`: the pages (home, `[eventSlug]`, about, camp, 404)
- `src/components/gallery/`: the homepage flyer wall (WebGL)
- `src/config/residents.ts`: the residents on the About page
- `src/components/select/characters/`: their 3D characters
- `src/config/music.ts` and `public/audio/`: the music loops

## Deploy

Hosted on Netlify. Every pull request gets a preview deploy. No environment
variables are needed.
