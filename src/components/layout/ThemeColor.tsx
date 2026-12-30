'use client'

import { useTheme } from 'next-themes'

/** Browser chrome colour that follows the chosen theme, not just the OS setting. */
export default function ThemeColor() {
  const { resolvedTheme } = useTheme()
  if (!resolvedTheme) return null
  return (
    <meta
      name='theme-color'
      content={resolvedTheme === 'dark' ? '#0b0b0e' : '#f6f5f0'}
    />
  )
}
