import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Compare films', description: 'Put films side by side: scores, money, length and more.', alternates: { canonical: '/compare' } }

export default function SectionLayout({ children }: { children: React.ReactNode }) {
  return children
}
