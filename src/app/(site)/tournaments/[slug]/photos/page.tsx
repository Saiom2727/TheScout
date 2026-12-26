import { notFound } from 'next/navigation'
import { Images } from 'lucide-react'
import {
  getEditionBySlug,
  getTournamentPhotoRights,
  getTournamentPhotos,
} from '@/features/competitions/queries'
import { MatchPhotos } from '@/features/matches/match-photos'
import { EmptyState } from '@/ui/misc'

export default async function TournamentPhotosPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const e = await getEditionBySlug(slug)
  if (!e) notFound()
  const [photos, rights] = await Promise.all([getTournamentPhotos(e.id), getTournamentPhotoRights(e.id)])
  if (!photos.length && !rights.canAdd)
    return (
      <EmptyState
        icon={<Images className="size-6" />}
        title="No photos yet"
        hint="Behind-the-scenes photos from the organisers appear here."
      />
    )
  return (
    <MatchPhotos
      kind="tournament"
      matchId={e.id}
      photos={photos}
      canAdd={rights.canAdd}
      canModerate={rights.canModerate}
      meId={rights.meId}
    />
  )
}
