import forms from '@tailwindcss/forms'
import typography from '@tailwindcss/typography'
import { fontFamily } from 'tailwindcss/defaultTheme'

/** A theme colour defined as RGB channels in globals.css, so /opacity modifiers work. */
const token = (name) => `rgb(var(--c-${name}) / <alpha-value>)`

/** @type {import('tailwindcss').Config} */
const config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  // Themes are switched with [data-theme] on <html> (next-themes).
  darkMode: ['selector', '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        paper: token('paper'), // page background
        surface: token('surface'), // raised panels, header, controls
        ink: token('ink'), // text, primary buttons
        muted: token('muted'), // secondary text
        accent: token('accent'), // links, highlights, stickers
        'on-accent': token('on-accent'), // text on accent
        frame: token('frame'), // flyer frames: sky by day, fuchsia by night
      },
      // Legacy names (used by the camp/admin pages), mapped onto the tokens above.
      backgroundColor: {
        default: token('paper'),
        invert: token('ink'),
      },
      borderColor: {
        default: token('frame'),
        invert: token('paper'),
      },
      textColor: {
        default: token('ink'),
        invert: token('paper'),
        onaccent: token('on-accent'),
      },
      stroke: {
        default: token('frame'),
        invert: token('paper'),
        accent: token('accent'),
      },
      fill: {
        default: token('ink'),
        invert: token('paper'),
        accent: token('accent'),
      },
      fontFamily: {
        sans: ['var(--font-sans)', ...fontFamily.sans],
        // Titles only: Inter, always with tight tracking and leading.
        display: ['var(--font-display)', ...fontFamily.sans],
        mono: ['var(--font-mono)', ...fontFamily.mono],
      },
      aspectRatio: {
        din: '1 / 1.4142',
      },
      maxWidth: {
        max: '180rem',
      },
      typography: (theme) => ({
        DEFAULT: {
          css: {
            '--tw-prose-body': theme('colors.ink / 0.86'),
            '--tw-prose-headings': theme('colors.ink / 1'),
            '--tw-prose-lead': theme('colors.muted / 1'),
            '--tw-prose-links': theme('colors.accent / 1'),
            '--tw-prose-bold': theme('colors.ink / 1'),
            '--tw-prose-counters': theme('colors.muted / 1'),
            '--tw-prose-bullets': theme('colors.accent / 1'),
            '--tw-prose-hr': theme('colors.ink / 0.1'),
            '--tw-prose-quotes': theme('colors.ink / 1'),
            '--tw-prose-quote-borders': theme('colors.accent / 1'),
            '--tw-prose-captions': theme('colors.muted / 1'),
            '--tw-prose-code': theme('colors.ink / 1'),
            'h1, h2, h3, h4': {
              letterSpacing: '-0.02em',
              fontWeight: '700',
            },
            a: {
              textDecorationColor: theme('colors.accent / 0.4'),
              textUnderlineOffset: '3px',
            },
            '.hashtag': {
              opacity: '0',
              position: 'absolute',
              marginLeft: '0.4ch',
              color: theme('colors.accent / 1'),
              cursor: 'pointer',
            },
            'h1:hover .hashtag, h2:hover .hashtag, h3:hover .hashtag': {
              opacity: '100%',
            },
          },
        },
      }),
    },
  },
  plugins: [typography, forms],
}

export default config
