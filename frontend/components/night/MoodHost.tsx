'use client'
import { useState } from 'react'
import type { Limits, Mood } from '@/lib/movie-night'

const cannot: Record<string, string> = {
  people: 'actors or directors', titles: 'films similar to a title (add it as a favourite below instead)',
  streaming: 'where a film is streaming', ratings: 'ratings or awards', other: 'one part of your request',
}

/** One message in, a set of choices out. The person checks them before anything is saved. */
export function MoodHost({ aiAvailable, disabled, onRead }: { aiAvailable: boolean; disabled: boolean; onRead: (message: string, useAi: boolean) => Promise<Mood | undefined> }) {
  const [message, setMessage] = useState('')
  const [useAi, setUseAi] = useState(true)
  const [mood, setMood] = useState<Mood | null>(null)
  const [reading, setReading] = useState(false)
  return <form className="mood-host" onSubmit={async event => {
    event.preventDefault()
    if (reading) return
    setReading(true)
    try { setMood(await onRead(message.trim(), aiAvailable && useAi) ?? null) } finally { setReading(false) }
  }}>
    <label htmlFor="night-mood">What are you in the mood for?</label>
    <div className="mood-line"><textarea id="night-mood" rows={2} value={message} onChange={event => setMessage(event.target.value)} minLength={2} maxLength={280} required placeholder="Tired, nothing sad, under 2 hours" aria-describedby="night-mood-privacy"/><button className="cta-button" disabled={disabled || reading}>{reading ? 'Reading…' : 'Tell the host'}</button></div>
    {aiAvailable && <label className="mood-ai"><input type="checkbox" checked={useAi} onChange={event => setUseAi(event.target.checked)}/>Read my message with AI</label>}
    <p id="night-mood-privacy" className="meta">{aiAvailable && useAi ? 'Only this message goes to the AI service. We don’t save it, and your friends won’t see it.' : 'We don’t save your message, and your friends won’t see it.'}</p>
    <div role="status">{mood && <>
      <p className="mood-answer">{mood.understood ? 'Got it. I filled in your choices below. Change anything I misread, then save.' : 'I couldn’t find a genre, length, year or language in that. Try “funny, under 2 hours”, or choose below.'}</p>
      {mood.unsupported.length > 0 && <p className="meta">I can’t search by {mood.unsupported.map(kind => cannot[kind]).join(', or ')}.</p>}
    </>}</div>
  </form>
}

const lengths = [90, 100, 120, 150, 180]
const eras: [string, number | null, number | null][] = [['Before 1980', null, 1979], ['1980s', 1980, 1989], ['1990s', 1990, 1999], ['2000s', 2000, 2009], ['Since 2010', 2010, null]]
const yearsLabel = (from: number | null, to: number | null) => from && to ? `${from} to ${to}` : from ? `Since ${from}` : `Up to ${to}`

export function LimitsEditor({ genres, limits, onChange }: { genres: string[]; limits: Limits; onChange: (next: Limits) => void }) {
  const era = limits.year_from || limits.year_to ? `${limits.year_from ?? ''}:${limits.year_to ?? ''}` : ''
  const known = eras.some(([, from, to]) => era === `${from ?? ''}:${to ?? ''}`)
  return <fieldset className="night-limits"><legend>Limits for tonight</legend>
    <div className="limit-row">
      <label>Longest film<select value={limits.max_runtime ?? ''} onChange={event => onChange({ ...limits, max_runtime: event.target.value ? Number(event.target.value) : null })}>
        <option value="">Any length</option>
        {[...new Set([...lengths, ...(limits.max_runtime ? [limits.max_runtime] : [])])].sort((a, b) => a - b).map(minutes => <option key={minutes} value={minutes}>{minutes} minutes</option>)}
      </select></label>
      <label>Released<select value={era} onChange={event => { const [from, to] = event.target.value.split(':'); onChange({ ...limits, year_from: Number(from) || null, year_to: Number(to) || null }) }}>
        <option value="">Any year</option>
        {eras.map(([name, from, to]) => <option key={name} value={`${from ?? ''}:${to ?? ''}`}>{name}</option>)}
        {era && !known && <option value={era}>{yearsLabel(limits.year_from, limits.year_to)}</option>}
      </select></label>
      <label>Avoid a genre<select value="" onChange={event => onChange({ ...limits, avoid: [...limits.avoid, event.target.value] })} disabled={limits.avoid.length >= 8}>
        <option value="">Choose one</option>
        {genres.filter(genre => !limits.avoid.includes(genre)).map(genre => <option key={genre}>{genre}</option>)}
      </select></label>
    </div>
    {(limits.avoid.length > 0 || limits.languages.length > 0) && <div className="night-people">
      {limits.avoid.map(genre => <button type="button" key={genre} onClick={() => onChange({ ...limits, avoid: limits.avoid.filter(item => item !== genre) })}>No {genre} <span aria-hidden="true">×</span><span className="sr-only">(remove)</span></button>)}
      {limits.languages.map(language => <button type="button" key={language} onClick={() => onChange({ ...limits, languages: limits.languages.filter(item => item !== language) })}>{language} only <span aria-hidden="true">×</span><span className="sr-only">(remove)</span></button>)}
    </div>}
  </fieldset>
}
