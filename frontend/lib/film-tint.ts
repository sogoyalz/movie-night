import 'server-only'

import sharp from 'sharp'
import type { MovieSummary } from '@/lib/api'
import { accentFor, lightFrom, type FilmLight, type Tint } from '@/lib/film-light'

const WAIT_MS = 2_500
const KEEP = 2_000
const known = new Map<string, Promise<Tint | null>>()
const linear = (value: number) => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
const apart = (a: number, b: number) => Math.abs((a - b + 540) % 360 - 180)

/** The hue that fills most of a picture, and the strongest one that contrasts with it. */
export function readTint(pixels: Uint8Array): Tint | null {
  const weights = new Array<number>(36).fill(0)
  let chromaTotal = 0, seen = 0
  for (let i = 0; i + 2 < pixels.length; i += 3) {
    const [r, g, b] = [linear(pixels[i] / 255), linear(pixels[i + 1] / 255), linear(pixels[i + 2] / 255)]
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
    const lightness = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s
    if (lightness < 0.16) continue // black bars and shadows say nothing about colour
    const x = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, y = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
    const chroma = Math.hypot(x, y)
    seen += 1
    chromaTotal += chroma
    weights[Math.floor((Math.atan2(y, x) * 180 / Math.PI + 360) % 360 / 10)] += chroma ** 1.5
  }
  if (!seen) return null
  const smooth = weights.map((weight, i) => weight + 0.6 * (weights[(i + 1) % 36] + weights[(i + 35) % 36]))
  const total = weights.reduce((sum, weight) => sum + weight, 0)
  const hue = smooth.indexOf(Math.max(...smooth)) * 10 + 5
  const others = smooth.map((weight, i) => apart(i * 10 + 5, hue) > 75 ? weight : 0)
  const strongest = Math.max(...others)
  return { hue, accentHue: strongest > total * 0.12 ? others.indexOf(strongest) * 10 + 5 : accentFor(hue), chroma: chromaTotal / seen * 1.35 }
}

async function fetchTint(url: string): Promise<Tint | null> {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(WAIT_MS), cache: 'no-store' })
    if (!response.ok) return null
    const { data } = await sharp(Buffer.from(await response.arrayBuffer())).resize(48, 48, { fit: 'fill' }).removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true })
    return readTint(data)
  } catch {
    return null
  }
}

/** Only TMDB stills are read; other artwork keeps the house colours. */
export function filmTint(film: Pick<MovieSummary, 'backdrop_url' | 'poster_url'>): Promise<Tint | null> {
  const size = /^https:\/\/image\.tmdb\.org\/t\/p\/\w+\//
  const source = film.backdrop_url || film.poster_url
  if (!source || !size.test(source)) return Promise.resolve(null)
  const url = source.replace(size, 'https://image.tmdb.org/t/p/w300/')
  const remembered = known.get(url)
  if (remembered) return remembered
  if (known.size >= KEEP) known.delete(known.keys().next().value!)
  const tint = fetchTint(url).then(result => { if (!result) known.delete(url); return result })
  known.set(url, tint)
  return tint
}

export async function filmLight(film: Pick<MovieSummary, 'backdrop_url' | 'poster_url'>): Promise<FilmLight | undefined> {
  const tint = await filmTint(film)
  return tint ? lightFrom(tint) : undefined
}

export interface SpotlightFilm { film: MovieSummary; light?: FilmLight }

const series = (film: MovieSummary) => (film.franchise || film.title.split(':')[0]).toLowerCase()

/** A different set each day, one film from each series: acclaimed films whose stills are vivid and unlike each other. */
export async function chooseSpotlight(films: MovieSummary[], day = Math.floor(Date.now() / 86_400_000), count = 6): Promise<SpotlightFilm[]> {
  const pool = films.filter(film => film.backdrop_url).slice(0, 60)
  const step = 7 // walks the whole list before repeating
  const candidates = [...new Set(Array.from({ length: Math.min(24, pool.length) }, (_, i) => pool[(day * 5 + i * step) % pool.length]))]
  const read = await Promise.all(candidates.map(async film => ({ film, tint: await filmTint(film) })))
  const vivid = read.filter(entry => entry.tint).sort((a, b) => b.tint!.chroma - a.tint!.chroma)
  const chosen: typeof read = []
  for (const gap of [40, 20, 0]) {
    for (const entry of vivid) {
      if (chosen.length < count && !chosen.includes(entry) && chosen.every(other => series(other.film) !== series(entry.film) && apart(other.tint!.hue, entry.tint!.hue) >= gap)) chosen.push(entry)
    }
  }
  for (const film of [...pool, ...films]) if (chosen.length < count && !chosen.some(entry => entry.film.id === film.id)) chosen.push({ film, tint: null })
  return chosen.map(({ film, tint }) => ({ film, light: tint ? lightFrom(tint) : undefined }))
}
