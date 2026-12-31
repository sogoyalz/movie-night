import type { Metadata } from 'next'
import { PageStill } from '@/components/shared/PageStill'
import { getBoxOffice } from '@/lib/server-api'
import { BoxOfficeView } from './box-office-view'

export const metadata: Metadata = { title: 'Box office', description: 'The highest-earning films, the best returns and the biggest budgets.' }
export const dynamic = 'force-dynamic'

export default async function BoxOfficePage() {
  return <><PageStill pick={3} /><BoxOfficeView initial={await getBoxOffice() ?? undefined} /></>
}
