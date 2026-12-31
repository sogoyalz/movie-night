import type { Metadata } from 'next'
import { PageStill } from '@/components/shared/PageStill'

export const metadata: Metadata = { title: 'Movie Match', description: 'Say what you feel like watching and get films that fit.' }

export default function SectionLayout({ children }: { children: React.ReactNode }) {
  return <><PageStill pick={3} />{children}</>
}
