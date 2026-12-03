import CharacterPreview from '@/components/select/dev/CharacterPreview'
import { CHARACTER_IDS, type CharacterId } from '@/components/select/types'
import { notFound } from 'next/navigation'

/**
 * Development only: one select-screen character on a turntable, for
 * building and screenshotting the models. ?c=<id>&yaw=<deg>&t=<s>&sil=1&reduced=1
 */
export default async function CharactersPreviewPage({
  searchParams,
}: {
  searchParams: Promise<{ c?: string }>
}) {
  if (process.env.NODE_ENV === 'production') notFound()
  const { c } = await searchParams
  const id = (CHARACTER_IDS as readonly string[]).includes(c ?? '')
    ? (c as CharacterId)
    : null
  return <CharacterPreview id={id} />
}
