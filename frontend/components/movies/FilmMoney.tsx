'use client'

import Link from 'next/link'
import { useQuery } from '@tanstack/react-query'
import { Reveal } from '@/components/shared/Reveal'
import { movieApi, type MovieDetail } from '@/lib/api'
import { formatCurrency, ordinal } from '@/lib/formatters'

// Room is kept for the amount, so both bars are measured against the same length.
const barWidth = (share: number) => ({ width: `calc((100% - 140px) * ${share.toFixed(4)})` })

/** What the film cost and earned, and where that puts it. Absent when nobody recorded it. */
export function FilmMoney({ movie }: { movie: MovieDetail }) {
  const { budget_usd: budget, box_office_usd: earned } = movie.facts
  const takings = useQuery({ queryKey: ['takings', movie.id], queryFn: () => movieApi.getTakings(movie.id), enabled: Boolean(earned), staleTime: 5 * 60 * 1000 }).data
  if (!earned) return null
  const widest = Math.max(earned, budget ?? 0)
  const year = movie.release_date.slice(0, 4)
  return <Reveal><section className="film-money" aria-labelledby="money-title">
    <h2 className="film-heading" id="money-title">Box office</h2>
    <div className="money-columns">
      <dl className="money-bars">
        <div><dt>Earned</dt><dd><i style={barWidth(earned / widest)} /><strong>{formatCurrency(earned)}</strong></dd></div>
        {budget && <div data-cost><dt>Cost to make</dt><dd><i style={barWidth(budget / widest)} /><strong>{formatCurrency(budget)}</strong></dd></div>}
      </dl>
      {takings?.rank && <ul className="money-standing">
        {takings.multiple && <li><strong>{takings.multiple}×</strong> its budget</li>}
        <li><strong>{ordinal(takings.rank)}</strong> of {takings.ranked_films.toLocaleString('en-US')} films here by earnings</li>
        {takings.year_rank && takings.year_films > 2 && <li><strong>{ordinal(takings.year_rank)}</strong> of {takings.year_films} from {year}</li>}
      </ul>}
    </div>
    <p className="film-credit">Amounts come from Wikidata, with a few corrected from the AFI Catalog. They are not adjusted for inflation. Marketing costs are not included. <Link href="/box-office">See the box office charts</Link></p>
  </section></Reveal>
}
