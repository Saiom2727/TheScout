import { redirect } from 'next/navigation'

/** Old address: everything moved to /settings. */
export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ password?: string }>
}) {
  const { password } = await searchParams
  redirect(password === 'updated' ? '/settings?password=updated' : '/settings')
}
