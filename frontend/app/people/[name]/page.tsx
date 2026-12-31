import type { Metadata } from 'next'
import { FilmLightStyle } from '@/components/shared/FilmLightStyle'
import { MovieArtwork } from '@/components/shared/MovieArtwork'
import { PersonView } from '@/components/people/PersonView'
import { filmLight } from '@/lib/film-tint'
import { largeStill } from '@/lib/formatters'
import { personStory } from '@/lib/people-photos'
import { getPerson } from '@/lib/server-api'

type Props = { params: Promise<{ name: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const name = decodeURIComponent((await params).name)
  return { title: name, description: `Films, roles, box office and collaborators of ${name}.` }
}

export default async function PersonPage({ params }: Props) {
  const name = decodeURIComponent((await params).name)
  const person = await getPerson(name)
  const story = await personStory(person?.name ?? name, person?.roles ?? ['Cast'])
  const film = person && [...person.films].filter(item => item.backdrop_url).sort((a, b) => b.tmdb_popularity - a.tmdb_popularity)[0]
  return <>
    <FilmLightStyle light={film ? await filmLight(film) : undefined} />
    {film && <div className="page-still" aria-hidden="true"><MovieArtwork src={largeStill(film.backdrop_url)} title={film.title} genres={film.genres} backdrop priority /></div>}
    <PersonView key={name} name={name} initialPerson={person ?? undefined} story={story} />
  </>
}
