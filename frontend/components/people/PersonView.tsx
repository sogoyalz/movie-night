'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useQuery } from '@tanstack/react-query'
import { isAxiosError } from 'axios'
import { Portrait } from '@/components/people/Portrait'
import { MovieArtwork } from '@/components/shared/MovieArtwork'
import { MovieCard } from '@/components/shared/MovieCard'
import { EmptyState, ErrorState, LoadingState } from '@/components/shared/QueryState'
import { Reveal } from '@/components/shared/Reveal'
import { SectionHeading } from '@/components/shared/SectionHeading'
import { movieApi, type CreditedFilm, type PersonProfile } from '@/lib/api'
import { formatCurrency } from '@/lib/formatters'
import type { PersonStory } from '@/lib/people-photos'

const FIRST = 24
const jobNames: Record<string, string> = { Cast: 'Actor', Director: 'Director', Writer: 'Writer', Producer: 'Producer', Composer: 'Music', Cinematographer: 'Cinematography', Editor: 'Editing' }
const partnerNames: Record<string, string> = { ...jobNames, Cast: 'On screen' }
const isMissing = (error: unknown) => isAxiosError(error) && error.response?.status === 404

function credit(film: CreditedFilm) {
  const other = film.jobs.filter(job => job !== 'Cast').map(job => jobNames[job] ?? job)
  return [...(film.jobs.includes('Cast') ? [film.character ? `as ${film.character}` : 'Actor'] : []), ...other].join(', ')
}

export function PersonView({ name, initialPerson, story }: { name: string; initialPerson?: PersonProfile; story: PersonStory | null }) {
  const [job, setJob] = useState('')
  const [all, setAll] = useState(false)
  const query = useQuery({ queryKey: ['person', name], queryFn: () => movieApi.getPerson(name), initialData: initialPerson, retry: (count, error) => !isMissing(error) && count < 3 })
  const person = query.data
  const known = person ? [...person.films].sort((a, b) => b.tmdb_popularity - a.tmdb_popularity).slice(0, 6) : []
  const best = person?.films.filter(film => film.box_office_usd).sort((a, b) => b.box_office_usd! - a.box_office_usd!)[0]
  const chosen = person?.films.filter(film => !job || film.jobs.includes(job)) ?? []
  const shown = all ? chosen : chosen.slice(0, FIRST)
  const years = person?.films.map(film => Number(film.release_date.slice(0, 4))) ?? []

  return <main className="page-shell person-page">
    <header className="person-hero">
      <Portrait name={person?.name ?? name} src={story?.photo} />
      <div>
        <h1 className="hero-title">{person?.name ?? name}</h1>
        {(story?.description || person) && <p className="person-line">{story?.description ?? person!.roles.map(role => jobNames[role] ?? role).join(', ')}</p>}
        {story?.biography && <p className="person-biography">{story.biography}</p>}
        {story && <p className="film-credit">{story.biography && <>From <a href={story.article} rel="noreferrer">Wikipedia</a>, licensed <a href="https://creativecommons.org/licenses/by-sa/4.0/" rel="license noreferrer">CC BY-SA 4.0</a>. </>}{story.photo && story.photoPage && <a href={story.photoPage} rel="noreferrer">Photo credit and licence</a>}</p>}
      </div>
    </header>
    {query.isPending && <LoadingState title="Finding their films" description="Gathering roles, films and collaborators." />}
    {query.isError && (isMissing(query.error) ? <EmptyState title="Nothing here yet" description="No film in the library credits this person. Try searching instead." /> : <ErrorState title="These films didn’t load" description="Try again in a moment." onRetry={() => void query.refetch()} />)}
    {person && <>
      <dl className="person-numbers">
        <div><dt>{person.film_count === 1 ? 'Film here' : 'Films here'}</dt><dd>{person.film_count}</dd></div>
        {person.box_office_usd > 0 && <div><dt>Combined box office of {person.box_office_films} {person.box_office_films === 1 ? 'film' : 'films'}</dt><dd>{formatCurrency(person.box_office_usd)}</dd></div>}
        {best && person.box_office_films > 1 && <div><dt>Biggest hit, {formatCurrency(best.box_office_usd!)}</dt><dd><Link href={`/movies/${best.slug}`}>{best.title}</Link></dd></div>}
        {person.genres.length > 0 && <div><dt>Mostly</dt><dd>{person.genres.slice(0, 2).map((genre, index) => <span key={genre}>{index > 0 && ', '}<Link href={`/genres/${encodeURIComponent(genre)}`}>{genre}</Link></span>)}</dd></div>}
      </dl>
      {person.film_count > 6 && <Reveal><section className="home-chapter"><SectionHeading title="Start with these" /><div className="film-rail">{known.map(film => <MovieCard key={film.id} movie={film} note={credit(film)} />)}</div></section></Reveal>}
      {person.collaborators.length > 0 && <Reveal><section className="home-chapter"><SectionHeading title="Often works with" /><ul className="partner-list">{person.collaborators.map(partner => <li key={partner.name}><Link href={`/people/${encodeURIComponent(partner.name)}`}><strong>{partner.name}</strong><span>{partnerNames[partner.role] ?? partner.role}, {partner.film_count} films together</span></Link></li>)}</ul></section></Reveal>}
      <section className="home-chapter"><SectionHeading title="Every film" description={`${chosen.length} ${chosen.length === 1 ? 'film' : 'films'}${Math.min(...years) === Math.max(...years) ? '' : `, ${Math.min(...years)} to ${Math.max(...years)}`}`} />
        {person.roles.length > 1 && <div className="choice-row" role="group" aria-label="Show work as">{['', ...person.roles].map(role => <button key={role} aria-pressed={job === role} onClick={() => { setJob(role); setAll(false) }}>{role ? jobNames[role] ?? role : 'All'}</button>)}</div>}
        <ol className="credit-list">{shown.map((film, index) => {
          const year = film.release_date.slice(0, 4)
          return <li key={film.id}><Link href={`/movies/${film.slug}`}>
            <span className="credit-year">{shown[index - 1]?.release_date.slice(0, 4) === year ? <span className="sr-only">{year}</span> : year}</span>
            <span className="credit-poster"><MovieArtwork src={film.poster_url} title={film.title} genres={film.genres} year={Number(year)} sizes="56px" /></span>
            <span className="credit-film"><strong>{film.title}</strong><small>{credit(film)}</small></span>
            <span className="credit-money">{film.box_office_usd ? formatCurrency(film.box_office_usd) : film.status === 'released' ? '' : 'Coming'}</span>
          </Link></li>
        })}</ol>
        {chosen.length > shown.length && <button className="cta-button secondary-button" onClick={() => setAll(true)}>Show all {chosen.length} films</button>}
      </section>
    </>}
  </main>
}
