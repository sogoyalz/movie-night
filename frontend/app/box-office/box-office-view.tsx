'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useQuery } from '@tanstack/react-query'
import { MovieArtwork } from '@/components/shared/MovieArtwork'
import { EmptyState, ErrorState, LoadingState } from '@/components/shared/QueryState'
import { movieApi, type BoxOfficeCharts, type EarningFilm } from '@/lib/api'
import { formatCurrency } from '@/lib/formatters'

type ChartName = 'top_earners' | 'best_returns' | 'biggest_budgets' | 'yearly_winners'
const charts: Record<ChartName, { label: string; about: string; value: (film: EarningFilm) => number; text: (film: EarningFilm) => string; aside: (film: EarningFilm) => string }> = {
  top_earners: { label: 'Highest earning', about: 'The films that took the most money.', value: film => film.box_office_usd!, text: film => formatCurrency(film.box_office_usd!), aside: film => film.budget_usd ? `Cost ${formatCurrency(film.budget_usd)}` : '' },
  best_returns: { label: 'Small budget, big hit', about: 'Earnings compared with what the film cost to make.', value: film => film.multiple!, text: film => `${Math.round(film.multiple!)}×`, aside: film => `Cost ${formatCurrency(film.budget_usd!)}, earned ${formatCurrency(film.box_office_usd!)}` },
  biggest_budgets: { label: 'Most expensive', about: 'The films that cost the most to make.', value: film => film.budget_usd!, text: film => formatCurrency(film.budget_usd!), aside: film => film.box_office_usd ? `Earned ${formatCurrency(film.box_office_usd)}` : '' },
  yearly_winners: { label: 'Winner of each year', about: 'The highest earner here from each year.', value: film => film.box_office_usd!, text: film => formatCurrency(film.box_office_usd!), aside: film => film.budget_usd ? `Cost ${formatCurrency(film.budget_usd)}` : '' },
}

export function BoxOfficeView({ initial }: { initial?: BoxOfficeCharts }) {
  const [name, setName] = useState<ChartName>('top_earners')
  const query = useQuery({ queryKey: ['box-office'], queryFn: movieApi.getBoxOffice, initialData: initial })
  const chart = charts[name], films = query.data?.[name] ?? []
  const most = Math.max(1, ...films.map(chart.value))
  return <main className="page-shell box-office-page">
    <section className="hero-panel"><h1 className="hero-title">Follow the money</h1><p className="hero-copy">What films cost, what they earned, and the tiny ones that got rich.</p></section>
    <div className="choice-row" role="group" aria-label="Chart">{(Object.keys(charts) as ChartName[]).map(key => <button key={key} aria-pressed={key === name} onClick={() => setName(key)}>{charts[key].label}</button>)}</div>
    {query.isPending && <LoadingState title="Counting the takings" description="Gathering budgets and earnings." />}
    {query.isError && <ErrorState title="Box office unavailable" description="The charts could not be loaded." onRetry={() => void query.refetch()} />}
    {query.data && !films.length && <EmptyState title="No figures yet" description="No film in the library has these amounts recorded." />}
    {query.data && films.length > 0 && <>
      <p className="chart-about">{chart.about}</p>
      <ol className="money-chart" key={name}>{films.map((film, index) => <li key={film.id}><Link href={`/movies/${film.slug}`}>
        <span className="chart-place">{name === 'yearly_winners' ? film.year : index + 1}</span>
        <span className="credit-poster"><MovieArtwork src={film.poster_url} title={film.title} genres={film.genres} year={film.year} sizes="56px" /></span>
        <span className="chart-film"><span><strong>{film.title}</strong>{name !== 'yearly_winners' && <small>{film.year}</small>}</span><i style={{ width: `${Math.max(1, chart.value(film) / most * 100)}%` }} /></span>
        <span className="chart-value"><strong>{chart.text(film)}</strong><small>{chart.aside(film)}</small></span>
      </Link></li>)}</ol>
      <p className="film-credit">Based on {query.data.film_count.toLocaleString('en-US')} films here with recorded earnings. Amounts come from Wikidata, with a few corrected from the AFI Catalog, and are not adjusted for inflation, so older hits look smaller than they were.</p>
    </>}
  </main>
}
