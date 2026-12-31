import type { Metadata } from 'next'
import { UNLISTED } from '@/lib/site'

export const metadata: Metadata = { title: 'Watchlist', robots: UNLISTED }

export default function SectionLayout({ children }: { children: React.ReactNode }) {
  return children
}
