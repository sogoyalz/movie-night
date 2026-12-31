import type { ReactNode } from 'react'
import Link from 'next/link'
import { ArrowUpRight } from 'lucide-react'
import { Reveal } from '@/components/shared/Reveal'
import type { MovieDetail } from '@/lib/api'
import { collectionPath, type CollectionKind } from '@/lib/collections'
import { formatCurrency, formatReleaseDate, formatRuntime } from '@/lib/formatters'

const linked = (names: string[], base: string) => names.map((name, index) => <span key={name}>{index > 0 && ', '}<Link href={`${base}/${encodeURIComponent(name)}`}>{name}</Link></span>)

const gathered = (names: string[], kind: CollectionKind) => names.map((name, index) => <span key={name}>{index > 0 && ', '}<Link href={collectionPath(kind, name)}>{name}</Link></span>)

function Group({ title, rows }: { title: string; rows: [string, ReactNode][] }) {
  const known = rows.filter(([, value]) => Array.isArray(value) ? value.length : value)
  if (!known.length) return null
  return <div className="record-group"><h3>{title}</h3><dl>{known.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></div>
}

/** Only known facts appear; unknown rows are left out instead of saying "n/a". */
export function FilmRecord({ movie }: { movie: MovieDetail }) {
  const { facts } = movie
  const list = (values: string[]) => values.join(', ')
  return <Reveal><section aria-labelledby="record-title">
    <h2 className="film-heading" id="record-title">Film details</h2>
    <div className="film-record">
      <Group title="Behind the camera" rows={[
        ['Director', linked(movie.directors, '/people')], ['Writer', linked(movie.writers, '/people')], ['Producer', linked(facts.producers, '/people')],
        ['Music', linked(facts.composers, '/people')], ['Cinematography', linked(facts.cinematographers, '/people')], ['Editing', linked(facts.editors, '/people')],
      ]} />
      <Group title="Production" rows={[
        ['Studio', linked(movie.studios, '/studios')], ['Country', gathered(facts.countries, 'country')], ['Language', gathered(facts.languages, 'language')],
        ['Based on', gathered(facts.based_on, 'based-on')], ['Set in', gathered(facts.set_in, 'set-in')], ['Filmed in', gathered(facts.filming_locations, 'filmed-in')], ['Themes', gathered(facts.subjects, 'theme')],
      ]} />
      <Group title="Release" rows={[
        ['Released', formatReleaseDate(movie.release_date)], ['Running time', formatRuntime(movie.runtime)], ['Rated', movie.rated],
        ['Budget', facts.budget_usd && formatCurrency(facts.budget_usd)], ['Box office', facts.box_office_usd ? formatCurrency(facts.box_office_usd) : movie.box_office],
        ['Awards', !facts.awards.length && movie.awards], ['Streaming', movie.streaming_on.length > 0 && <>{list(movie.streaming_on)} <small>{movie.field_sources.streaming_on === 'generated' ? 'Illustrative. ' : ''}Varies by region. <a href="https://www.justwatch.com/" rel="noreferrer">Check JustWatch</a></small></>],
      ]} />
    </div>
    <p className="film-links">
      {facts.official_website && <a href={facts.official_website} rel="noreferrer nofollow">Official site <ArrowUpRight size={14} aria-hidden="true" /></a>}
      {movie.imdb_id && <a href={`https://www.imdb.com/title/${movie.imdb_id}/`} rel="noreferrer">IMDb <ArrowUpRight size={14} aria-hidden="true" /></a>}
      {facts.wikidata_url && <a href={facts.wikidata_url} rel="noreferrer">Wikidata <ArrowUpRight size={14} aria-hidden="true" /></a>}
      <Link href={`/compare?ids=${movie.id}`}>Compare with another film <ArrowUpRight size={14} aria-hidden="true" /></Link>
    </p>
  </section></Reveal>
}
