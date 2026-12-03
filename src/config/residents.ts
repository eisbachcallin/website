import type { CharacterId } from '@/components/select/types'

export interface ResidentLink {
  url: string
  platform: string
}

/** A made-up 0–10 rating for the character select's stat bars. */
export interface ResidentStat {
  label: string
  value: number
}

export interface Resident {
  /** Which 3D character stands for them on the about page's select screen. */
  id: CharacterId
  /** Set in their own type on the select: see `components/select/nameStyles.ts`. */
  name: string
  /** Another name they go by, shown under the name. */
  aka?: string
  /** One short line: what they do. */
  role: string
  /** Three or four playful stats, 0–10. */
  stats: ResidentStat[]
  description: string
  /** Old press photo (low-res). */
  avatar?: string
  links?: ResidentLink[]
}

const residents: Resident[] = [
  {
    id: 'miso',
    name: 'Miso',
    role: 'Drum & bass DJ & producer',
    stats: [
      { label: 'BASS', value: 10 },
      { label: 'BREAKS', value: 8 },
      { label: 'UMAMI', value: 9 },
    ],
    avatar: '/artists/miso.jpg',
    description:
      "Munich-born DJ and producer Miso discovered his love for drum n' bass in London's nightlife. Inspired by the hard rhythms and screaming basslines of the city, he is dedicated to a mix of everything the genre has to offer. Whether vocal-based, break-heavy or just groovy, nothing is safe from his three decks and is promptly served with plenty of bass.",
    links: [
      {
        url: 'https://blendits.bandcamp.com/album/voodoo-princess-loopholes',
        platform: 'Bandcamp',
      },
      {
        url: 'https://www.beatport.com/artist/miso/10741',
        platform: 'Beatport',
      },
      {
        url: 'https://soundcloud.com/misoelectronica',
        platform: 'Soundcloud',
      },
    ],
  },
  {
    id: 'turdbaby',
    name: 'Dubz.you',
    aka: 'Turdbaby',
    role: 'Bass music DJ',
    stats: [
      { label: 'WOBBLE', value: 9 },
      { label: 'GENRES', value: 10 },
      { label: 'CHAOS', value: 10 },
      { label: 'BEDTIME', value: 1 },
    ],
    avatar: '/artists/dubz.jpg',
    description:
      'Dubz.you aka Dubzlinger aka Turdbaby takes you on a colorful journey through all varieties of bass music, be it soulful garage, gritty dubstep, uptempo kuduro, brostep, or almighty jungle; simply an eclectic mix of everything that can lead to the fringes of breakcore and dark dub - anything goes, as long as the rave is in ruins afterwards!',
    links: [
      {
        url: 'https://dubz.you/',
        platform: 'Website',
      },
      {
        url: 'https://instagram.com/dubz.you',
        platform: 'Instagram',
      },
    ],
  },
  {
    id: 'noisecolors',
    name: 'Noise Colors',
    role: 'DJ & producer duo',
    stats: [
      { label: 'TEAMWORK', value: 10 },
      { label: 'SCRATCH', value: 8 },
      { label: 'NOISE', value: 9 },
      { label: 'COLOUR', value: 9 },
    ],
    avatar: '/artists/noisecolors.jpg',
    description:
      "Two passionate musicians and producers from Munich, Germany, have joined forces to create a fresh Drum & Bass and Dubstep project: 'Noise Colors'. Their live trademark - two Mixers with three turntables - has proven itself on numerous occasions. Supporting artists like 'Mind Vortex' and playing regularly at plenty of local venues such as 'The Drum & Bass Issue', 'Isar Bass', 'Clandestino Rave', 'Neokeller' and 'Eisbach Callin', they build up their reputation as one of Munich's freshest electronic acts.",
    links: [
      {
        url: 'https://soundcloud.com/noise-colors',
        platform: 'Soundcloud',
      },
    ],
  },
  {
    id: 'treasureirie',
    name: 'MC Treasure Irie',
    role: 'MC & singer',
    stats: [
      { label: 'FLOW', value: 10 },
      { label: 'LYRICS', value: 10 },
      { label: 'STAMINA', value: 9 },
    ],
    avatar: '/artists/treasureirie.jpg',
    description:
      'MC Treasure Irie is a DJ, lead singer, and MC. He exclusively sings his own songs and lyrics, which revolve around social criticism, politricks, and life’s controversies. MC Treasure Irie originally comes from Ecuador and can now look back on a 20-year stage career. The word acrobat started with a hip-hop band in his hometown of Memmingen. After various reggae bands and sound projects in dub, hip-hop & drum’n’bass, MC Treasure Irie has been active on the mic for the Dandelion Soundsystem for over 10 years, as well as with Eisbach Callin’, Siren Sisters, at Rootsbase/Fusion Festival, and the Siko Munich. He writes his lyrics in English, patois slang, as well as in German.',
    links: [
      {
        url: 'https://m.facebook.com/people/MC-Treasure-Irie/100030951506983/',
        platform: 'Facebook',
      },
    ],
  },
  {
    id: 'weiky',
    name: 'Weiky',
    role: 'Techno DJ',
    stats: [
      { label: 'VITAMINS', value: 10 },
      { label: 'GROOVE', value: 9 },
      { label: 'MYSTERY', value: 8 },
      { label: 'IRONY', value: 7 },
    ],
    avatar: '/artists/weiky.jpg',
    description:
      'Sweet, full of vitamins and somehow mysterious: The live sets of Munich DJ Weiky are as exotic and intoxicating as the fruit. It’s no secret; just take one part each of Techno, Tech House and Minimal Techno, mix it with a pinch of humor and self-irony and the result is a dish that makes you dance until dawn: Weiky.',
    links: [
      {
        url: 'https://www.mixcloud.com/Weiky/',
        platform: 'Mixcloud',
      },
    ],
  },
  {
    id: 'visionaer',
    name: 'Visionaer',
    role: 'Visualist',
    stats: [
      { label: 'COLOUR', value: 10 },
      { label: 'CHUTZPAH', value: 9 },
      { label: 'GLITCH', value: 9 },
    ],
    avatar: '/artists/visionaer.png',
    description:
      'Munich-based visualist Visionär casts a colorful universe on the wall, a flowing journey through music using a mix of inputs. Whether street scenes, distorted beyond recognition in an ecstatic rush of color or shining pale behind a filter; whether Soviet cartoons, Hungarian Magarin advertisements, or Murnau’s Nosferatu: with an attitude between love of detail and chutzpah, everything is shredded, reassembled, clothed and sent onto the stage. Basically, whatever is at hand can be blasted through the digital ether and into the audience’s optic nerves. So even the audience itself, a half-empty beer bottle, yesterday’s newspaper or just the way to the bakery can morph into a flashing blazing inferno of shapes and colors.',
  },
  {
    id: 'datboi',
    name: '6099x',
    role: 'Designer of every flyer',
    stats: [
      { label: 'STEALTH', value: 10 },
      { label: 'FLYERS', value: 10 },
      { label: 'SIGHTINGS', value: 1 },
    ],
    description:
      'Nobody has seen 6099x at a party. Everybody has seen their work: every flyer, every poster, every glitch on this site came out of that hood.',
    links: [{ url: '/', platform: 'All flyers' }],
  },
]

export default residents
