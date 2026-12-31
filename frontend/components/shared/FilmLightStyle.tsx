import { lightCss, type FilmLight } from '@/lib/film-light'

/** Lights the whole page, header and footer included, for as long as it is on screen. */
export function FilmLightStyle({ light }: { light?: FilmLight }) {
  return light ? <style>{lightCss(light)}</style> : null
}
