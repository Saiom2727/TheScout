/** Full-screen layout (no header or tab bar) for pitch-side tools. */
export default function FocusLayout({ children }: { children: React.ReactNode }) {
  return <main className="flex min-h-dvh flex-col bg-ink text-white">{children}</main>
}
