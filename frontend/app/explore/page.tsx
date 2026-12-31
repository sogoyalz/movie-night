import type { Metadata } from 'next'
import { ExploreView } from '@/components/explore/ExploreView'
import { PageStill } from '@/components/shared/PageStill'
import { getCollections } from '@/lib/server-api'

export const metadata: Metadata = { title: 'Explore', description: 'Films gathered by theme, filming place, setting, award, source, country and language.' }

export default async function ExplorePage() {
  return <><PageStill pick={2} /><ExploreView initial={await getCollections() ?? undefined} /></>
}
