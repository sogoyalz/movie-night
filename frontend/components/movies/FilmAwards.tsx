import Link from 'next/link'
import { Reveal } from '@/components/shared/Reveal'
import type { MovieDetail } from '@/lib/api'
import { collectionPath, groupAwards } from '@/lib/collections'

/** Every recorded prize, each leading to the other films that won it. */
export function FilmAwards({ movie }: { movie: MovieDetail }) {
  const { awards, nominations } = movie.facts
  if (!awards.length) return null
  return <Reveal><section aria-labelledby="awards-title">
    <h2 className="film-heading" id="awards-title">{awards.length === 1 ? 'One award' : `${awards.length} awards`}</h2>
    <div className="award-groups">{groupAwards(awards).map(({ body, prizes }) => <div key={body}>
      <h3>{body}{prizes.length > 1 && <span>{prizes.length} wins</span>}</h3>
      <ul>{prizes.map(({ award, prize }) => <li key={award}><Link href={collectionPath('award', award)}>{prize}</Link></li>)}</ul>
    </div>)}</div>
    <p className="film-credit">{nominations ? `${nominations} ${nominations === 1 ? 'nomination is' : 'nominations are'} on record too. ` : ''}Awards as listed on Wikidata, which may be incomplete.</p>
  </section></Reveal>
}
