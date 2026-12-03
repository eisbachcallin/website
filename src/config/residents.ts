interface ResidentLink {
  url: string
  platform: string
}

export interface Resident {
  name: string
  description: string
  /** Old press photo (low-res); cards show the caricature when there is one. */
  avatar?: string
  /** Hand-drawn line caricature: black ink on transparent, square SVG. */
  caricature?: string
  /** What the caricature shows, for screen readers. */
  caricatureAlt?: string
  links?: ResidentLink[]
}

const residents: Resident[] = [
  {
    name: 'Miso',
    avatar: '/artists/miso.jpg',
    caricature: '/caricatures/miso.svg',
    caricatureAlt:
      'Miso drawn as a grinning DJ in big headphones with a steaming bowl of miso soup for a hat, juggling three records',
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
    name: 'Dubz.you',
    avatar: '/artists/dubz.jpg',
    caricature: '/caricatures/dubz.svg',
    caricatureAlt:
      'Dubz.you drawn as a mischievous baby in a nappy, huge headphones and a pacifier, raving on a shaking subwoofer amid rubble',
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
    name: 'Noise Colors',
    avatar: '/artists/noisecolors.jpg',
    caricature: '/caricatures/noisecolors.svg',
    caricatureAlt:
      'Noise Colors drawn as two rats in snapbacks, shades and gold chains: one throws a peace sign on a boombox, the other scratches a record',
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
    name: 'MC Treasure Irie',
    avatar: '/artists/treasureirie.jpg',
    caricature: '/caricatures/treasureirie.svg',
    caricatureAlt:
      'MC Treasure Irie drawn belting into a microphone while a treasure chest of lyric sheets, notes and coins bursts open beside him',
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
    name: 'Weiky',
    avatar: '/artists/weiky.jpg',
    caricature: '/caricatures/weiky.svg',
    caricatureAlt:
      'Weiky drawn as a cool, fuzzy kiwi fruit with its top sliced off, wearing shades and headphones and holding a kiwi cocktail',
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
    name: 'Visionaer',
    avatar: '/artists/visionaer.png',
    caricature: '/caricatures/visionaer.svg',
    caricatureAlt:
      'Visionaer drawn with a film projector for a head, beaming a spiral, an eye and shredded images',
    description:
      'Munich-based visualist Visionär casts a colorful universe on the wall, a flowing journey through music using a mix of inputs. Whether street scenes, distorted beyond recognition in an ecstatic rush of color or shining pale behind a filter; whether Soviet cartoons, Hungarian Magarin advertisements, or Murnau’s Nosferatu: with an attitude between love of detail and chutzpah, everything is shredded, reassembled, clothed and sent onto the stage. Basically, whatever is at hand can be blasted through the digital ether and into the audience’s optic nerves. So even the audience itself, a half-empty beer bottle, yesterday’s newspaper or just the way to the bakery can morph into a flashing blazing inferno of shapes and colors.',
  },
  {
    name: '6099x',
    caricature: '/caricatures/6099x.svg',
    caricatureAlt:
      'A figure in a black hoodie, face hidden in shadow except for two little eyes, painting the Eisbach Callin logo with a brush',
    description:
      'Nobody has seen 6099x at a party. Everybody has seen their work: every flyer, every poster, every glitch on this site came out of that hood.',
  },
]

export default residents
