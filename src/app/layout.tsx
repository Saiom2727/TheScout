import type { Metadata, Viewport } from 'next'
import { Barlow_Condensed, Geist, Geist_Mono } from 'next/font/google'
import './globals.css'
import { PwaSupport } from '@/features/shell/pwa'
import { ConfirmHost } from '@/ui/confirm'
import { env } from '@/lib/env'

const geistSans = Geist({ variable: '--font-geist-sans', subsets: ['latin'] })
const geistMono = Geist_Mono({ variable: '--font-geist-mono', subsets: ['latin'] })
// Condensed display face for headlines, scores and shirt numbers.
const barlow = Barlow_Condensed({
  variable: '--font-barlow',
  subsets: ['latin'],
  weight: ['500', '600', '700', '800'],
  style: ['normal', 'italic'],
})

export const metadata: Metadata = {
  metadataBase: new URL(env.NEXT_PUBLIC_SITE_URL),
  title: { default: 'The Scout', template: '%s · The Scout' },
  description: 'Football’s social network: teams, matches, verified stats and the people who play.',
  appleWebApp: { capable: true, title: 'The Scout', statusBarStyle: 'black-translucent' },
  icons: { apple: '/icons/180' },
}

export const viewport: Viewport = {
  themeColor: '#0c0d10',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${barlow.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        {children}
        <PwaSupport />
        <ConfirmHost />
      </body>
    </html>
  )
}
