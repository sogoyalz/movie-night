import type { Fit, Result, Room } from '@/lib/movie-night'

const word = (score: number) => score >= 75 ? 'Great fit' : score >= 40 ? 'Partly fits' : 'A stretch'

/** Everyone's fit, never their choices. Scores come from the same code that ranked the films. */
export function FairnessView({ result, members }: { result: Result; members: Room['members'] }) {
  const people = result.fits.flatMap(fit => { const member = members.find(item => item.account_id === fit.account_id); return member ? [{ ...fit, name: member.username }] : [] })
  const gave = people.find(person => person.account_id === result.fairness.gave_most)
  const verdict = result.fairness.level === 'open' ? 'Too few people shared a taste to compare.'
    : (result.fairness.lowest ?? 0) < 40 && result.fairness.level === 'even' ? 'An even compromise. It’s a stretch for everyone.'
    : result.fairness.level === 'even' ? 'A fair pick. Nobody is giving up much more than anyone else.'
    : gave ? `${gave.name} is compromising the most. They get first say next time.` : 'Some of you are compromising more than others.'
  return <section className="fairness" aria-label="How well it fits each of you">
    <h4>How well it fits each of you</h4>
    <ul>{people.map(person => <li key={person.account_id}>
      <span className="fairness-name">{person.name}</span>
      <span className="fairness-track" aria-hidden="true">{!!person.score && <span style={{ width: `${person.score}%` }} data-low={person.score < 40 || undefined}/>}</span>
      <span className="fairness-word">{person.score === null ? 'Open to anything' : `${word(person.score)}, ${person.score}%`}</span>
    </li>)}</ul>
    <p>{verdict}</p>
  </section>
}

export function OwnFit({ fit }: { fit: Fit }) {
  if (fit.score === null) return null
  return <p className="own-fit">{fit.matches.length > 0 && <span>Fits you: {fit.matches.join(', ')}</span>}{fit.misses.map(miss => <span className="own-miss" key={miss}>{miss}</span>)}{fit.matches.length === 0 && fit.misses.length === 0 && <span>{fit.score === 100 ? 'Inside your limits' : 'Outside your usual genres'}</span>}</p>
}
