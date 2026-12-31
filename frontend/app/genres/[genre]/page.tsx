import type { Metadata } from 'next'
import { PageStill } from '@/components/shared/PageStill'
import { EntityMovieGrid } from '@/components/discovery/EntityMovieGrid'
import { genreLight } from '@/lib/film-light'

export async function generateMetadata({ params }: { params: Promise<{ genre: string }> }): Promise<Metadata> {
  return { title: decodeURIComponent((await params).genre) }
}

export default async function GenrePage({ params }: { params: Promise<{ genre: string }> }) {
  const genre = decodeURIComponent((await params).genre)
  return (
    <><PageStill from={{ genre }} light={genreLight(genre)} />
    <EntityMovieGrid
      title={genre}
      description={`Every ${genre.toLowerCase()} film in the library.`}
      browseParams={{ genre }}
    /></>
  )
}
