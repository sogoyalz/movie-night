import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FilmPage } from '@/components/movies/FilmPage'
import { FilmLightStyle } from '@/components/shared/FilmLightStyle'
import { filmLight } from '@/lib/film-tint'
import type { MovieDetail } from '@/lib/api'
import { getMovie } from '@/lib/server-api'

type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const movie = await getMovie((await params).slug)
  if (movie === 'missing') return { title: 'Movie not found' }
  if (!movie) return { title: 'Film' }
  const title = `${movie.title} (${movie.release_date.slice(0, 4)})`
  const description = (movie.overview || movie.facts.summary || `Cast, story and details for ${movie.title}.`).slice(0, 200)
  const image = movie.backdrop_url || movie.poster_url
  return { title, description, alternates: { canonical: `/movies/${encodeURIComponent(movie.slug)}` }, openGraph: { title, description, type: 'video.movie', images: image ? [image] : undefined } }
}

function structuredData(movie: MovieDetail) {
  const people = (names: string[]) => names.length ? names.map(name => ({ '@type': 'Person', name })) : undefined
  return JSON.stringify({
    '@context': 'https://schema.org', '@type': 'Movie', name: movie.title, datePublished: movie.release_date,
    description: movie.overview || undefined, image: movie.poster_url || undefined, genre: movie.genres,
    director: people(movie.directors), actor: people(movie.cast), sameAs: movie.facts.article_url || undefined,
  }).replace(/</g, '\\u003c')
}

export default async function MoviePage({ params }: Props) {
  const { slug } = await params
  const movie = await getMovie(slug)
  if (movie === 'missing') notFound()
  return <>
    <FilmLightStyle light={movie ? await filmLight(movie) : undefined} />
    {movie && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: structuredData(movie) }} />}
    <FilmPage key={slug} slug={slug} initialMovie={movie ?? undefined} />
  </>
}
