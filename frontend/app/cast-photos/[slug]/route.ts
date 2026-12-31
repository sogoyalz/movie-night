import { NextResponse } from 'next/server'
import { CATALOG_HEADERS } from '@/lib/catalog-cache'
import { castNotes } from '@/lib/people-photos'
import { getMovie } from '@/lib/server-api'

/** Portraits for one film's cast. Asked for by film, so it cannot be used to look up anything else. */
export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const movie = await getMovie((await params).slug)
  if (!movie || movie === 'missing') return NextResponse.json({}, { headers: { 'Cache-Control': 'no-store' } })
  const notes = await castNotes([...new Set([...movie.facts.cast_roles.map(role => role.name), ...movie.cast])])
  const photos = Object.fromEntries(Object.entries(notes).flatMap(([name, { photo }]) => photo ? [[name, photo]] : []))
  return NextResponse.json(photos, { headers: Object.keys(photos).length ? CATALOG_HEADERS : { 'Cache-Control': 'no-store' } })
}
