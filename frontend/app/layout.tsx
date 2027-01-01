import type { Metadata, Viewport } from 'next'
import localFont from 'next/font/local'
import { connection } from 'next/server'
import { SiteFooter } from '@/components/shared/SiteFooter'

import { SiteHeader } from '@/components/shared/SiteHeader'

import { SITE_URL } from '@/lib/site'
import './globals.css'
import { Providers } from './providers'

const siteFont = localFont({ src:'../public/fonts/red-hat-display-variable.woff2', variable:'--font-sans', display:'swap', weight:'300 900', adjustFontFallback:'Arial' })

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: 'Movie Night', template: '%s · Movie Night' },
  description: 'Discover films, save your watchlist, and choose what to watch together.',
  appleWebApp: { title: 'Movie Night', capable: true, statusBarStyle: 'black' },
  openGraph: { siteName: 'Movie Night', type: 'website' },
}

export const viewport: Viewport = { themeColor: '#170e47' }

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  // Each visit needs its own one-time script value (see proxy.ts), so no page is built ahead of time.
  await connection()
  return (
    <html lang="en" className={siteFont.variable} data-scroll-behavior="smooth">
      <body>
        <Providers>
          <div className="site-frame">
            <a className="skip-link" href="#main-content">Skip to content</a>
            <SiteHeader />
            <div id="main-content" tabIndex={-1} />
            {children}
            <SiteFooter />
          </div>
        </Providers>
      </body>
    </html>
  )
}
