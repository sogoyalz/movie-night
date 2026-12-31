import type { Metadata } from 'next'
import { PageStill } from '@/components/shared/PageStill'

export const metadata: Metadata = { title: 'Discover', description: 'Find a film by mood, genre and more.' }

export default function SectionLayout({ children }: { children: React.ReactNode }) {
  return <><PageStill pick={2} />{children}</>
}
