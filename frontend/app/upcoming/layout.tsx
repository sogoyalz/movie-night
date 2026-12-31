import type { Metadata } from 'next'
import { PageStill } from '@/components/shared/PageStill'

export const metadata: Metadata = { title: 'Upcoming films', description: 'Films on the way, with release dates and trailers.' }

export default function SectionLayout({ children }: { children: React.ReactNode }) {
  return <><PageStill pick={5} />{children}</>
}
