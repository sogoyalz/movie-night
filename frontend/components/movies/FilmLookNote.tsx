import Link from 'next/link'
import { Reveal } from '@/components/shared/Reveal'
import { FILM_LOOKS, lessonTitle } from '@/lib/cinematography'

/** For films the guide has watched closely: what to look for, and what people criticise. */
export function FilmLookNote({ slug }: { slug: string }) {
  const film = Object.hasOwn(FILM_LOOKS, slug) ? FILM_LOOKS[slug] : undefined
  if (!film) return null
  return <Reveal><section aria-labelledby="look-title">
    <h2 className="film-heading" id="look-title">How it looks</h2>
    <div className="film-prose"><p>{film.look}</p>{film.argued && <p><strong>Not everyone agrees.</strong> {film.argued}</p>}
      <Link className="text-action" href={`/cinematography#${film.lesson}`}>Try it yourself: {lessonTitle(film.lesson)}</Link></div>
  </section></Reveal>
}
