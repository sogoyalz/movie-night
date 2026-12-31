import type { Metadata } from 'next'
import { PageStill } from '@/components/shared/PageStill'
import { EntityMovieGrid } from '@/components/discovery/EntityMovieGrid'

export async function generateMetadata({ params }: { params: Promise<{ studio: string }> }): Promise<Metadata> {
  return { title: decodeURIComponent((await params).studio) }
}

export default async function StudioPage({ params }: { params: Promise<{ studio: string }> }) {
  const studio = decodeURIComponent((await params).studio)
  return (
    <><PageStill from={{ studio }} />
    <EntityMovieGrid
      title={studio}
      description={`Films in the library from ${studio}.`}
      browseParams={{ studio }}
    /></>
  )
}
