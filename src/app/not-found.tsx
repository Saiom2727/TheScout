import { ButtonLink } from '@/ui/button'

export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-start justify-center gap-4 px-4 py-20">
      <p className="font-display text-sm font-bold uppercase tracking-[0.3em] text-ink/65">404</p>
      <h1 className="font-display text-5xl font-extrabold uppercase italic leading-none">Off the pitch</h1>
      <p className="text-ink/65">That page doesn’t exist, or it has moved.</p>
      <ButtonLink href="/">Back home</ButtonLink>
    </main>
  )
}
