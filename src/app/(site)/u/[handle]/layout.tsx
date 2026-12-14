import { notFound } from 'next/navigation'
import { getPerson } from '@/features/identity/queries'

// Checks the profile exists before the loading screen streams (404 stays 404).
export default async function PersonLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ handle: string }>
}) {
  const { handle } = await params
  if (!(await getPerson(handle))) notFound()
  return children
}
