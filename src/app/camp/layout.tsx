import type { Metadata } from 'next'

// The page itself can be a client component (see `page.event.tsx.bak`), so the metadata lives here.
export const metadata: Metadata = {
  // Absolute: the root template would otherwise make it "Eisbach Callin Camp · Eisbach Callin".
  title: { absolute: 'Eisbach Callin Camp' },
  description: 'Private, invitation-only event.',
}

export default function CampLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return children
}
