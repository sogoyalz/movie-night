import type { Metadata } from 'next'
import { PageStill } from '@/components/shared/PageStill'
import { EntityMovieGrid } from '@/components/discovery/EntityMovieGrid'

export async function generateMetadata({ params }: { params: Promise<{ name: string }> }): Promise<Metadata> {
  return { title: decodeURIComponent((await params).name) }
}

export default async function PersonPage({ params }: { params: Promise<{ name: string }> }) {
  const name = decodeURIComponent((await params).name)
  return (
    <><PageStill from={{ q: name }} />
    <EntityMovieGrid
      title={name}
      description={`Films in the library featuring ${name}, on screen or behind the camera.`}
      browseParams={{ q: name }}
    /></>
  )
}
