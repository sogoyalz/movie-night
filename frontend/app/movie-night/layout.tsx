import type { Metadata } from 'next'
import { PageStill } from '@/components/shared/PageStill'

export const metadata: Metadata = { title: 'Group Night', description: 'Choose a film with friends: private votes, fair picks and one reveal.' }

export default function SectionLayout({ children }: { children: React.ReactNode }) {
  return <><PageStill pick={4} />{children}</>
}
