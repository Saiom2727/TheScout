import { SiteHeader } from '@/features/shell/header'

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SiteHeader />
      {/* bottom padding leaves room for the mobile tab bar */}
      <main className="flex flex-1 flex-col pb-24 md:pb-0">{children}</main>
    </>
  )
}
