import { test, expect } from '@playwright/test'
import { accentFor, lightFrom } from '../lib/film-light'

const luminance = (color: string) => [1, 3, 5].map(at => parseInt(color.slice(at, at + 2), 16) / 255)
  .map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)
  .reduce((total, value, i) => total + value * [0.2126, 0.7152, 0.0722][i], 0)
const contrast = (a: string, b: string) => (Math.max(luminance(a), luminance(b)) + 0.05) / (Math.min(luminance(a), luminance(b)) + 0.05)

test('text stays readable whatever colour a film lends the page', () => {
  for (let hue = 0; hue < 360; hue += 5) {
    for (const chroma of [0, 0.05, 0.3]) {
      for (const accentHue of [accentFor(hue), (hue + 180) % 360]) {
        const light = lightFrom({ hue, accentHue, chroma })
        for (const color of Object.values(light)) expect(color).toMatch(/^#[0-9a-f]{6}$/)
        for (const ground of [light.bg, light.bgSoft, light.surface, light.surfaceStrong, light.surfaceSoft]) {
          expect(contrast('#ffffff', ground)).toBeGreaterThan(4.5)
          expect(contrast(light.muted, ground)).toBeGreaterThan(4.5)
          expect(contrast(light.accent, ground)).toBeGreaterThan(4.5)
        }
        expect(contrast('#ffffff', light.panel)).toBeGreaterThan(4.5)
        expect(contrast(light.ink, light.accent)).toBeGreaterThan(4.5)
      }
    }
  }
})
