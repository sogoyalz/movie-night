import type { Metadata } from 'next'
import Link from 'next/link'
import { CameraGuide } from '@/components/guide/CameraGuide'
import { MovieArtwork } from '@/components/shared/MovieArtwork'
import { ARGUED, FILM_LOOKS, lessonTitle, stillFor } from '@/lib/cinematography'

export const metadata: Metadata = { title: 'How films look', description: 'Cinematography and colour grading for beginners. Move the camera, the light and the colours of one scene, then see the same choices in real films.', alternates: { canonical: '/cinematography' } }

export default function CinematographyPage() {
  return <main className="page-shell guide-page">
    <section className="hero-panel"><h1 className="hero-title">Be the camera.</h1><p className="hero-copy">Cinematography is the way a film is photographed: where the camera stands, where the light comes from, which colours are left at the end. You don’t need to know any of it. Change this one shot and see what each choice does.</p></section>
    <CameraGuide />
    <section className="home-chapter argued" aria-labelledby="argued-title">
      <div className="section-header"><div><h2 id="argued-title">Was that a good idea?</h2><p>A look can be skilful and still annoy people. These five were praised and criticised. Watch a few minutes and decide for yourself.</p></div></div>
      <ul>{ARGUED.map(slug => {
        const film = FILM_LOOKS[slug]
        return <li key={slug}>
          <Link className="argued-still" href={`/movies/${slug}`} aria-hidden="true" tabIndex={-1}><MovieArtwork src={stillFor(film)} title={film.title} backdrop sizes="(max-width: 700px) 92vw, 420px" /></Link>
          <div><h3><Link href={`/movies/${slug}`}>{film.title}</Link> <small>{film.year}</small></h3><p>{film.look}</p><p>{film.argued}</p><a className="text-action" href={`#${film.lesson}`}>Try it: {lessonTitle(film.lesson)}</a></div>
        </li>
      })}</ul>
    </section>
    <section className="home-chapter" aria-labelledby="tonight-title">
      <div className="section-header"><div><h2 id="tonight-title">Try this tonight</h2><p>Pick any scene you like, turn the sound off, and ask:</p></div></div>
      <ul className="tonight-questions"><li>Where is the light coming from, and what does it hide?</li><li>How near are we to the person who is talking? Does that change?</li><li>Which colour keeps coming back?</li><li>When the camera moves, what do we learn?</li></ul>
      <p className="film-credit">The scene is an original drawing. The notes on films are our own, and taste varies.</p>
    </section>
  </main>
}
