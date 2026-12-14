import { notFound } from 'next/navigation'
import { getTeamBySlug } from '@/features/teams/queries'

// Checks the team exists before the loading screen streams, so a missing
// team still answers 404 (the page reuses this cached query).
export default async function TeamLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  if (!(await getTeamBySlug(slug))) notFound()
  return children
}
