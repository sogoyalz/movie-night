import Link from 'next/link'
import { CinemaHero } from '@/components/home/CinemaHero'
import { TrendingMovies } from '@/components/home/TrendingMovies'
import { ReleasedMovies } from '@/components/home/ReleasedMovies'
import { UpcomingMovies } from '@/components/home/UpcomingMovies'
import { HomeSignalOverview } from '@/components/home/HomeSignalOverview'
import { RecentFilms } from '@/components/home/RecentFilms'
import { BuzzRanking } from '@/components/home/BuzzRanking'
import { MovieArtwork } from '@/components/shared/MovieArtwork'
import { SectionHeading } from '@/components/shared/SectionHeading'
import { Reveal } from '@/components/shared/Reveal'
import { EmptyState } from '@/components/shared/QueryState'
import { genreLight } from '@/lib/film-light'
import { chooseSpotlight } from '@/lib/film-tint'
import { getAcclaimedFilms, getHomePagePayload, getLatestFilms } from '@/lib/server-api'

export const dynamic = 'force-dynamic'
const doorGenres = ['Science Fiction', 'Romance', 'Animation', 'Thriller', 'Comedy', 'Horror', 'Adventure', 'Crime']
const exampleVotes = ['All 4 said yes', '3 of 4', '1 of 4']

export default async function Home() {
  const [homepage, acclaimed, latest] = await Promise.all([getHomePagePayload(), getAcclaimedFilms(), getLatestFilms()])
  const spotlight = homepage ? await chooseSpotlight(latest.length >= 6 ? latest : acclaimed.length ? acclaimed : homepage.trending) : undefined
  // One lonely title does not make a release calendar.
  const hasUpcoming = (homepage?.upcoming.length ?? 0) > 1
  const featured = new Set(spotlight?.map(entry => entry.film.id))
  const used = new Set<number>()
  const doors = doorGenres.map(genre => {
    const film = [...acclaimed.filter(movie => movie.genres[0] === genre), ...acclaimed, ...(homepage?.trending ?? [])].find(movie => movie.backdrop_url && movie.genres.includes(genre) && !used.has(movie.id) && !featured.has(movie.id))
    if (film) used.add(film.id)
    return { genre, film }
  })
  const ballot = acclaimed.filter(movie => movie.poster_url && !used.has(movie.id) && !featured.has(movie.id)).slice(0, 3)
  return <main className="home-page">
    <CinemaHero spotlight={spotlight} />
    <div className="home-content">
      <section id="tonight" className="home-chapter"><Reveal><SectionHeading title="Everyone’s watching" href="/movies" action="See the library" />{homepage ? <TrendingMovies movies={homepage.trending} /> : <EmptyState title="Films are on their way" description="They’ll appear here once the film library is awake." />}</Reveal></section>
      <section className="home-chapter explore-doors" aria-label="More ways in">
        <Link className="explore-door explore-door-wide" href="/guess"><strong>Guess the film</strong><span>One a day, seen from far too close. You get six tries.</span></Link>
        <Link className="explore-door" href="/reel"><strong>The Reel</strong><span>Scroll through films one at a time, each with a fact worth knowing.</span></Link>
        <Link className="explore-door" href="/explore"><strong>Explore</strong><span>Every time-travel film, everything shot in Vancouver, all the Best Picture winners here.</span></Link>
        <Link className="explore-door" href="/box-office"><strong>Box office</strong><span>What films cost, what they earned, and which tiny ones got rich.</span></Link>
        <Link className="explore-door" href="/cinematography"><strong>How films look</strong><span>New to cinematography? Move the camera, the light and the colours yourself.</span></Link>
      </section>
      <RecentFilms />
      <Reveal><section className="night-panel" aria-labelledby="social-title">
        <div><h2 id="social-title">Pick a film your friends will like too</h2><p>Invite up to eight people. Everyone votes in private, then you see what matched.</p><Link className="cta-button" href="/movie-night">Start a movie night</Link></div>
        {ballot.length === 3 && <figure><ul>{ballot.map((film, i) => <li key={film.id}><span className="ballot-poster"><MovieArtwork src={film.poster_url} title={film.title} genres={film.genres} year={Number(film.release_date.slice(0, 4))} /></span><strong>{film.title}</strong><span>{exampleVotes[i]}</span></li>)}</ul><figcaption>An example of how a vote turns out</figcaption></figure>}
      </section></Reveal>
      <section className="home-chapter"><Reveal><SectionHeading title="What are you in the mood for?" href="/discover" action="See every genre" /><div className="genre-doors">{doors.map(({ genre, film }) => <Link className="genre-door" style={{ backgroundColor: genreLight(genre)?.panel }} href={`/genres/${encodeURIComponent(genre)}`} key={genre}>{film && <MovieArtwork src={film.backdrop_url} title={film.title} genres={film.genres} backdrop sizes="(max-width: 1000px) 50vw, 360px" />}<h3>{genre}</h3></Link>)}</div></Reveal></section>
      {homepage && hasUpcoming && <section className="home-chapter"><Reveal><SectionHeading title="Coming soon" href="/upcoming" action="See the calendar" /><UpcomingMovies movies={homepage.upcoming} /></Reveal></section>}
      {homepage && <>
        <section className="home-chapter"><Reveal><SectionHeading title="Recently released" /><ReleasedMovies movies={homepage.released} /></Reveal></section>
        <details className="cinema-details"><summary>Behind the selection <span>Catalog coverage, source notes and attention scores</span></summary><HomeSignalOverview dashboard={homepage.dashboard} /><BuzzRanking dashboard={homepage.dashboard} /></details>
      </>}
    </div>
  </main>
}
