'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Copy } from 'lucide-react'
import { FilmPicker } from '@/components/guess/FilmPicker'
import { MovieArtwork } from '@/components/shared/MovieArtwork'
import { ErrorState, LoadingState } from '@/components/shared/QueryState'
import { type DailyFilm, movieApi } from '@/lib/api'
import { hintFrom, saveTry, shareText, streakOn, triesFor, type Try, useDailyRecord } from '@/lib/daily-film'
import { largeStill } from '@/lib/formatters'

// How close the camera is after each miss.
const CLOSENESS = [5, 3.9, 3, 2.3, 1.7, 1.3]

export function GuessGame() {
  // One film per visit: it must not change under someone playing at midnight.
  const film = useQuery({ queryKey: ['daily-film'], queryFn: movieApi.getDailyFilm, staleTime: Infinity, refetchOnWindowFocus: false })
  const record = useDailyRecord()
  return <main className="page-shell guess-page">
    <header><h1>Guess the film</h1><p>One film a day, seen from far too close. Each miss moves the camera back and gives you a clue.</p></header>
    {film.isError ? <ErrorState title="Today’s film didn’t load" description="Try again in a moment." onRetry={() => void film.refetch()} />
      : film.data && record ? <Round key={film.data.day} film={film.data} tries={triesFor(record, film.data.day)} streak={streakOn(record, film.data.day)} onRenew={() => void film.refetch()} />
        : <LoadingState title="Setting up the shot" description="Finding today’s film." />}
  </main>
}

function Round({ film, tries, streak, onRenew }: { film: DailyFilm; tries: Try[]; streak: number; onRenew: () => void }) {
  const won = tries.at(-1)?.correct ?? false
  const over = won || tries.length >= film.tries
  const guess = useMutation({ mutationFn: (id: number) => movieApi.guessDailyFilm(film.day, id), onSuccess: answer => saveTry(film.day, answer) })
  const clues = film.clues.slice(0, tries.length)
  const latest = tries.at(-1)
  return <>
    <div className={over ? 'guess-stage guess-stage-over' : 'guess-stage'}>
      <div>
        <div className="guess-frame">
          <Image src={largeStill(film.picture)!} alt={over ? '' : 'A close-up from today’s film'} fill priority sizes="(max-width: 1400px) 100vw, 1400px"
            style={{ transform: `scale(${over ? 1 : CLOSENESS[Math.min(tries.length, CLOSENESS.length - 1)]})`, transformOrigin: `${film.focus[0] * 100}% ${film.focus[1] * 100}%` }} />
        </div>
        <ol className="guess-marks" aria-label={`${tries.length} of ${film.tries} guesses used`}>{Array.from({ length: film.tries }, (_, index) => <li key={index} data-state={index >= tries.length ? 'open' : tries[index]?.correct ? 'right' : tries[index] ? 'wrong' : 'skipped'} />)}</ol>
      </div>
      <p className="sr-only" role="status">{won ? 'Right. You got it.' : over ? 'No guesses left.' : latest ? `Not ${latest.title}. ${hintFrom(latest)}` : latest === null ? `Skipped. ${clues.at(-1) ?? ''}` : ''}</p>
      {over ? <Result film={film} tries={tries} won={won} streak={streak} /> : <div className="guess-play">
        <div>
          <FilmPicker busy={guess.isPending} onPick={picked => guess.mutate(picked.id)} />
          <button className="text-action" disabled={guess.isPending} onClick={() => saveTry(film.day, null)}>{tries.length === film.tries - 1 ? 'Give up and see the film' : 'Skip and get a clue'}</button>
          {guess.isPending && <p role="status">Checking…</p>}
          {guess.isError && <p role="alert">That guess didn’t go through, so it doesn’t count. <button className="text-action" onClick={() => { guess.reset(); onRenew() }}>Reload today’s film</button></p>}
        </div>
        {clues.length > 0 && <section aria-labelledby="clues-title"><h2 id="clues-title">What you know</h2><ul className="guess-clues">{clues.map(clue => <li key={clue}>{clue}</li>)}</ul></section>}
      </div>}
    </div>
    {tries.some(Boolean) && <section className="guess-tries" aria-labelledby="tries-title"><h2 id="tries-title">Your guesses</h2>
      <ul>{tries.map((item, index) => item && <li key={index} data-right={item.correct || undefined}><strong>{item.title}</strong><span>{item.correct ? 'That’s the one.' : hintFrom(item)}</span></li>)}</ul></section>}
  </>
}

function Result({ film, tries, won, streak }: { film: DailyFilm; tries: Try[]; won: boolean; streak: number }) {
  const answer = useQuery({ queryKey: ['daily-answer', film.day], queryFn: () => movieApi.getDailyAnswer(film.day), staleTime: Infinity })
  const [copied, setCopied] = useState('')
  const next = new Date(film.next_at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
  const share = shareText(film.number, tries, film.tries, `${window.location.origin}/guess`)
  return <section className="guess-result" aria-labelledby="result-title">
    {answer.data && <Link className="guess-poster" href={`/movies/${answer.data.slug}`} tabIndex={-1} aria-hidden="true"><MovieArtwork src={answer.data.poster_url} title={answer.data.title} genres={answer.data.genres} year={Number(answer.data.release_date.slice(0, 4))} /></Link>}
    <div>
      <h2 id="result-title">{answer.data ? `${won ? 'Yes, it’s' : 'It was'} ${answer.data.title}` : won ? 'You got it' : 'It got away'}</h2>
      <p>{won ? tries.length === 1 ? 'First try. That’s showing off.' : `You got it in ${tries.length} guesses.` : 'Nobody gets them all.'}{won && streak > 1 ? ` That’s ${streak} days in a row.` : ''} The next film opens at {next}.</p>
      {answer.isError && <p role="alert">The film’s details didn’t load. <button className="text-action" onClick={() => void answer.refetch()}>Try again</button></p>}
      <div className="hero-actions">
        {answer.data && <Link className="cta-button" href={`/movies/${answer.data.slug}`}>Read about the film</Link>}
        <button className="cta-button secondary-button" onClick={async () => {
          try { await navigator.clipboard.writeText(share); setCopied('Copied. It doesn’t give the film away.') } catch { setCopied('Your browser blocked copying.') }
        }}><Copy size={15} aria-hidden="true" /> Copy my result</button>
      </div>
      <p role="status" className="meta">{copied}</p>
    </div>
  </section>
}
