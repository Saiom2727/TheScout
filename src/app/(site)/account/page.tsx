import type { Metadata } from 'next'
import { requireViewer } from '@/lib/auth/viewer'
import { logOut } from '@/features/auth/actions'
import { Card } from '@/ui/brand'
import { Button, ButtonLink } from '@/ui/button'

export const metadata: Metadata = { title: 'Account' }

export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ password?: string }>
}) {
  const viewer = await requireViewer('/account')
  const { password } = await searchParams

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-10 sm:px-6">
      <h1 className="font-display text-5xl font-extrabold uppercase italic leading-none tracking-tight">
        Account
      </h1>

      {password === 'updated' && (
        <p role="status" className="mt-6 rounded-xl bg-volt/50 px-4 py-3 text-sm font-semibold">
          Your password has been updated.
        </p>
      )}

      <Card className="mt-6 divide-y divide-ink/5">
        <div className="p-6">
          <p className="text-xs font-bold uppercase tracking-widest text-ink/65">Signed in as</p>
          <p className="mt-1 break-all text-lg font-semibold" data-testid="account-email">
            {viewer.email}
          </p>
        </div>
        <div className="flex flex-wrap gap-3 p-6">
          <ButtonLink href="/reset-password" variant="secondary" size="sm">
            Change password
          </ButtonLink>
          <form action={logOut}>
            <Button type="submit" variant="danger" size="sm">
              Log out
            </Button>
          </form>
        </div>
      </Card>

      <p className="mt-6 text-sm text-ink/65">
        Profiles, handles and organisations arrive in the next phase of V2.
      </p>
    </div>
  )
}
