import 'server-only'

import { Suspense } from 'react'
import { FilmLightStyle } from '@/components/shared/FilmLightStyle'
import { MovieArtwork } from '@/components/shared/MovieArtwork'
import { chooseSpotlight, filmLight } from '@/lib/film-tint'
import type { FilmLight } from '@/lib/film-light'
import { largeStill } from '@/lib/formatters'
import { getAcclaimedFilms, getFirstFilm } from '@/lib/server-api'

type Props = { /** Which of the day's stills to use, so sections differ. */ pick?: number; /** Or the leading film of a filtered list. */ from?: Record<string, string>; light?: FilmLight }

async function Still({ pick = 0, from, light }: Props) {
  const chosen = from ? undefined : (await chooseSpotlight(await getAcclaimedFilms()))[pick]
  const film = from ? await getFirstFilm(from) : chosen?.film
  const still = largeStill(film?.backdrop_url)
  return <>
    <FilmLightStyle light={light ?? chosen?.light ?? (film && await filmLight(film))} />
    {film && still && <div className="page-still" aria-hidden="true"><MovieArtwork src={still} title={film.title} genres={film.genres} backdrop priority /></div>}
  </>
}

/** Decoration only: the page is sent at once and the picture follows. */
export function PageStill(props: Props) {
  return <Suspense fallback={null}><Still {...props} /></Suspense>
}
