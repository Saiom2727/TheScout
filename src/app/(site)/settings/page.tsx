import type { Metadata } from 'next'
import Link from 'next/link'
import { Bell, ChevronRight, ImageIcon, KeyRound, LogOut, Pencil, ShieldCheck, UserRound } from 'lucide-react'
import { getMe, requireViewer } from '@/lib/auth/viewer'
import { logOut } from '@/features/auth/actions'
import { ThemeSettings } from '@/features/theme/theme-menu'
import { Card } from '@/ui/brand'

export const metadata: Metadata = { title: 'Settings' }

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={`s-${title}`} className="flex flex-col gap-3">
      <h2 id={`s-${title}`} className="font-display text-xl font-extrabold uppercase">
        {title}
      </h2>
      {children}
    </section>
  )
}

function Row({ href, icon, label }: { href: string; icon: React.ReactNode; label: string }) {
  return (
    <Link href={href} className="flex items-center gap-3 px-5 py-4 font-semibold hover:bg-ink/5">
      <span className="text-ink/70" aria-hidden>
        {icon}
      </span>
      <span className="flex-1">{label}</span>
      <ChevronRight className="size-4 text-ink/65" aria-hidden />
    </Link>
  )
}

/** One place for appearance, profile and account (incl. log out). */
export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ password?: string }>
}) {
  const viewer = await requireViewer('/settings')
  const me = await getMe()
  const { password } = await searchParams

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-8 px-4 py-10 sm:px-6">
      <h1 className="font-display text-5xl font-extrabold uppercase italic leading-none tracking-tight">
        Settings
      </h1>

      {password === 'updated' && (
        <p role="status" className="rounded-xl bg-volt px-4 py-3 text-sm font-semibold">
          Your password has been updated.
        </p>
      )}

      <Section title="Appearance">
        <Card className="p-5">
          <ThemeSettings />
          <p className="mt-3 text-sm text-ink/65">System follows your phone or computer’s setting.</p>
        </Card>
      </Section>

      <Section title="Profile">
        <Card className="divide-y divide-ink/5 overflow-hidden">
          {me ? (
            <>
              <Row
                href="/settings/profile"
                icon={<Pencil className="size-5" />}
                label="Edit profile and photo"
              />
              <Row href={`/u/${me.handle}`} icon={<UserRound className="size-5" />} label="View my profile" />
              <Row
                href={`/share/player/${me.handle}`}
                icon={<ImageIcon className="size-5" />}
                label="My player share card"
              />
              <Row href="/notifications" icon={<Bell className="size-5" />} label="Notifications" />
            </>
          ) : (
            <Row
              href="/onboarding"
              icon={<UserRound className="size-5" />}
              label="Finish setting up your profile"
            />
          )}
        </Card>
      </Section>

      <Section title="Account">
        <Card className="divide-y divide-ink/5 overflow-hidden">
          <div className="px-5 py-4">
            <p className="text-xs font-bold uppercase tracking-widest text-ink/65">Signed in as</p>
            <p className="mt-1 break-all font-semibold" data-testid="account-email">
              {viewer.email}
            </p>
          </div>
          <Row href="/reset-password" icon={<KeyRound className="size-5" />} label="Change password" />
          <form action={logOut}>
            <button
              type="submit"
              className="flex w-full items-center gap-3 px-5 py-4 text-left font-semibold text-live hover:bg-live/10"
            >
              <LogOut className="size-5" aria-hidden /> Log out
            </button>
          </form>
        </Card>
      </Section>

      <Section title="About">
        <Card className="overflow-hidden">
          <Row href="/privacy" icon={<ShieldCheck className="size-5" />} label="Privacy policy" />
        </Card>
      </Section>
    </div>
  )
}
