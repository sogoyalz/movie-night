/**
 * The colours a page takes on. Every film page is lit by its own still, so the
 * palette is built from two hues at fixed lightness: text stays readable
 * whatever the film looks like.
 */
export interface FilmLight { bg: string; bgSoft: string; surface: string; surfaceStrong: string; surfaceSoft: string; panel: string; border: string; muted: string; accent: string; accentHover: string; ink: string }
export interface Tint { hue: number; accentHue: number; chroma: number }

const gamma = (value: number) => value <= 0.0031308 ? 12.92 * value : 1.055 * value ** (1 / 2.4) - 0.055

/** OKLCH to hex, giving up saturation rather than lightness when a colour does not exist on screen. */
export function hex(lightness: number, chroma: number, hue: number): string {
  for (let c = chroma; ; c -= 0.005) {
    const a = Math.max(c, 0) * Math.cos(hue * Math.PI / 180), b = Math.max(c, 0) * Math.sin(hue * Math.PI / 180)
    const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3
    const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3
    const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3
    const rgb = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]
    if (c > 0 && rgb.some(value => value < -0.0005 || value > 1.0005)) continue
    return `#${rgb.map(value => Math.round(gamma(Math.min(1, Math.max(0, value))) * 255).toString(16).padStart(2, '0')).join('')}`
  }
}

export function lightFrom({ hue, accentHue, chroma }: Tint): FilmLight {
  const strength = Math.min(1, chroma / 0.12)
  const tone = (lightness: number, saturation: number) => hex(lightness, saturation * strength, hue)
  return {
    bg: tone(0.25, 0.115), bgSoft: tone(0.285, 0.12), surface: tone(0.315, 0.125), surfaceStrong: tone(0.355, 0.13), surfaceSoft: tone(0.395, 0.135),
    panel: tone(0.46, 0.18), border: tone(0.48, 0.1), muted: tone(0.86, 0.045),
    accent: hex(0.885, 0.155, accentHue), accentHover: hex(0.93, 0.11, accentHue), ink: tone(0.19, 0.06),
  }
}

export function lightCss(light: FilmLight): string {
  return `:root{${Object.entries(light).map(([name, value]) => `--${name.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`)}:${value}`).join(';')}}`
}

/** Yellow light, unless the film is already yellow. */
export const accentFor = (hue: number) => hue > 65 && hue < 125 ? 45 : 92

const genreHues: Record<string, number> = {
  Action: 32, Adventure: 155, Animation: 235, Comedy: 60, Crime: 255, Documentary: 195, Drama: 285, Family: 140, Fantasy: 305, History: 70,
  Horror: 22, Music: 335, Mystery: 270, Romance: 355, 'Science Fiction': 215, Thriller: 185, War: 125, Western: 48,
}
export function genreLight(genre: string): FilmLight | undefined {
  const hue = genreHues[genre]
  return hue === undefined ? undefined : lightFrom({ hue, accentHue: accentFor(hue), chroma: 0.12 })
}
