import { PageStill } from '@/components/shared/PageStill'

export default function SectionLayout({ children }: { children: React.ReactNode }) {
  return <><PageStill pick={4} />{children}</>
}
