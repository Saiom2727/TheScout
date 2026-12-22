import type { Metadata, Viewport } from 'next'
import { Inter_Tight } from 'next/font/google'
import './globals.css'
import { PwaSupport } from '@/features/shell/pwa'
import { ConfirmHost } from '@/ui/confirm'
import { THEME_INIT_SCRIPT } from '@/features/theme/theme'
import { env } from '@/lib/env'

// One variable font for everything: text, and the heavy tight headlines, scores
// and shirt numbers.
const interTight = Inter_Tight({ variable: '--font-inter-tight', subsets: ['latin'] })

export const metadata: Metadata = {
  metadataBase: new URL(env.NEXT_PUBLIC_SITE_URL),
  title: { default: 'The Scout', template: '%s · The Scout' },
  description:
    'Your football career on the record: every goal, match and trophy, verified and kept on your profile for good.',
  appleWebApp: { capable: true, title: 'The Scout', statusBarStyle: 'black-translucent' },
  icons: { apple: '/icons/180' },
}

export const viewport: Viewport = {
  themeColor: '#0b0b0c',
  colorScheme: 'light dark',
  // Lets iOS report the notch and home-indicator insets (env(safe-area-inset-*)),
  // which the header, tab bar and full-screen tools pad by. Without it they are 0
  // and the tab bar sits under the home indicator in the installed app.
  viewportFit: 'cover',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${interTight.variable} h-full antialiased`}
      // The theme script adds "dark" before React hydrates.
      suppressHydrationWarning
    >
      <head>
        {/* Fixed string, no user input. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col">
        {children}
        <PwaSupport />
        <ConfirmHost />
      </body>
    </html>
  )
}
