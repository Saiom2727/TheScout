import { notFound } from 'next/navigation'
import { z } from 'zod'
import { getMatch } from '@/features/matches/queries'

// Checks the match exists before the loading screen streams (404 stays 404).
export default async function MatchLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  if (!z.uuid().safeParse(id).success || !(await getMatch(id))) notFound()
  return children
}
