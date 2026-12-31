import type { Metadata } from 'next'
import { PageStill } from '@/components/shared/PageStill'

export const metadata: Metadata = { title: 'Film library', description: 'Browse every film by genre, year, studio and director.' }

export default function SectionLayout({ children }: { children: React.ReactNode }) {
  return <><PageStill pick={1} />{children}</>
}
