'use client'

import dynamic from 'next/dynamic'
import type { GalleryItem } from './engine'

// WebGL, storage and a random shuffle: browser only. Until it loads, the
// server-rendered centre poster stands in.
const Gallery = dynamic(() => import('./Gallery'), { ssr: false })

export default function GalleryLoader(props: {
  items: GalleryItem[]
  featured: number
}) {
  return <Gallery {...props} />
}
