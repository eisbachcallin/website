import type { Metadata } from 'next'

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
