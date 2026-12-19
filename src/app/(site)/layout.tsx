import { SiteHeader } from '@/features/shell/header'

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SiteHeader />
      {/* bottom padding leaves room for the mobile tab bar */}
      <main className="flex flex-1 flex-col pb-[calc(6rem_+_env(safe-area-inset-bottom))] md:pb-0">
        {children}
      </main>
    </>
  )
}
