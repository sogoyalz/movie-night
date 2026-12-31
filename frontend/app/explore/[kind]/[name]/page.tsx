import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { CollectionView } from '@/components/explore/CollectionView'
import { FilmLightStyle } from '@/components/shared/FilmLightStyle'
import { MovieArtwork } from '@/components/shared/MovieArtwork'
import { collectionTitle, isCollectionKind } from '@/lib/collections'
import { filmLight } from '@/lib/film-tint'
import { largeStill } from '@/lib/formatters'
import { getCollection } from '@/lib/server-api'

type Props = { params: Promise<{ kind: string; name: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { kind, name } = await params
  if (!isCollectionKind(kind)) return {}
  const title = collectionTitle(kind, decodeURIComponent(name))
  return { title, description: `${title}: every film in the library, with the directors and places they share.` }
}

export default async function CollectionPage({ params }: Props) {
  const { kind, name: encoded } = await params
  if (!isCollectionKind(kind)) notFound()
  const name = decodeURIComponent(encoded)
  const found = await getCollection(kind, name)
  const film = found?.films.find(item => item.backdrop_url)
  return <>
    <FilmLightStyle light={film ? await filmLight(film) : undefined} />
    {film && <div className="page-still" aria-hidden="true"><MovieArtwork src={largeStill(film.backdrop_url)} title={film.title} genres={film.genres} backdrop priority /></div>}
    <CollectionView key={`${kind}:${name}`} kind={kind} name={name} initial={found ?? undefined} />
  </>
}
