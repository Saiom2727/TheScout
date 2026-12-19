/** Full-screen layout (no header or tab bar) for pitch-side tools. */
export default function FocusLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col bg-ink pt-[env(safe-area-inset-top)] text-white">
      {children}
    </main>
  )
}
