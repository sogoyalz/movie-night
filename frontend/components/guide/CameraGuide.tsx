'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { MovieArtwork } from '@/components/shared/MovieArtwork'
import { blend, cameraFor, moveFrom, OPENING_SHOT, type Camera, type Move, type Shot } from '@/lib/camera'
import { describeShot, FILM_LOOKS, LESSONS, stillFor, type Lesson, type LessonId } from '@/lib/cinematography'
import { ShotScene } from './ShotScene'

const SETTLE_MS = 850
const MOVE_MS = 4200
const ease = (t: number) => t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2
const gentle = (t: number) => (1 - Math.cos(Math.PI * t)) / 2

/** Travels from wherever the camera is now, so choices made quickly never jump. */
function useCamera(start: Shot) {
  const [camera, setCamera] = useState<Camera>(() => cameraFor(start))
  const now = useRef(camera), frame = useRef(0)
  useEffect(() => () => cancelAnimationFrame(frame.current), [])
  const show = (next: Camera) => { now.current = next; setCamera(next) }
  const travel = (to: Camera, duration: number, curve: (t: number) => number, then?: () => void) => {
    cancelAnimationFrame(frame.current)
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { show(to); then?.(); return }
    const from = now.current
    let began = 0
    const step = (time: number) => {
      began ||= time
      const t = Math.min(1, (time - began) / duration)
      show(blend(from, to, curve(t)))
      if (t < 1) frame.current = requestAnimationFrame(step)
      else then?.()
    }
    frame.current = requestAnimationFrame(step)
  }
  return { camera, travel }
}

export function CameraGuide() {
  const [shot, setShot] = useState(OPENING_SHOT)
  const [lesson, setLesson] = useState<LessonId | null>(null)
  const [move, setMove] = useState<Move | null>(null)
  const { camera, travel } = useCamera(OPENING_SHOT)

  const choose = (from: Lesson, option: string) => {
    // The first choice in a lesson puts the camera where the difference is easiest to see.
    const base = lesson === from.id ? shot : { ...OPENING_SHOT, grade: shot.grade, ...from.begin }
    setLesson(from.id)
    if (from.control === 'move') {
      const [start, end] = moveFrom(base, option as Move)
      setMove(option as Move); setShot(base)
      travel(start, SETTLE_MS, ease, () => travel(end, MOVE_MS, gentle))
      return
    }
    const next = { ...base, [from.control]: option }
    setMove(null); setShot(next)
    travel(cameraFor(next), SETTLE_MS, ease)
  }
  const reset = () => { setLesson(null); setMove(null); setShot(OPENING_SHOT); travel(cameraFor(OPENING_SHOT), SETTLE_MS, ease) }
  const label = describeShot(shot)

  return <div className="camera-guide">
    <div className="shot-stage">
      <ShotScene camera={camera} light={shot.light} grade={shot.grade} label={label} />
      <div className="shot-note"><p aria-live="polite">{move ? 'The camera is moving. ' : ''}{label}</p><button type="button" className="text-action" onClick={reset}>Start again</button></div>
    </div>
    <div className="lessons">{LESSONS.map(item => {
      const options = Object.entries(item.options) as [string, { label: string; says: string }][]
      const current = item.control === 'move' ? move : shot[item.control]
      const chosen = options.find(([id]) => id === current)?.[1]
      return <section key={item.id} id={item.id} className="lesson" aria-labelledby={`${item.id}-title`}>
        <h2 id={`${item.id}-title`}>{item.title}</h2>
        <p>{item.text}</p>
        <div className="lesson-options" role="group" aria-labelledby={`${item.id}-title`}>{options.map(([id, option]) => <button key={id} type="button" aria-pressed={id === current} onClick={() => choose(item, id)}>{option.label}</button>)}</div>
        <p className="lesson-says">{chosen?.says ?? 'Choose one to see it.'}</p>
        <h3>See it in a film</h3>
        <ul className="lesson-films">{item.films.map(slug => {
          const film = FILM_LOOKS[slug]
          return <li key={slug}><Link href={`/movies/${slug}`}>
            <span className="lesson-still"><MovieArtwork src={stillFor(film)} title={film.title} backdrop sizes="140px" /></span>
            <span><strong>{film.title} <small>{film.year}</small></strong>{film.look}</span>
          </Link></li>
        })}</ul>
      </section>
    })}</div>
  </div>
}
