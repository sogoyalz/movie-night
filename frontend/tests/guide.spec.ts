import { test, expect } from '@playwright/test'
import { blend, cameraFor, graded, moveFrom, OPENING_SHOT, project, SIZES, STREET } from '../lib/camera'
import { FILM_LOOKS, LESSONS } from '../lib/cinematography'

const scaleAt = (camera: Parameters<typeof project>[0], z: number) => Number(project(camera).layer(z).transform.match(/scale\((.+)\)/)![1])

test('the drawn camera behaves like a real one', () => {
  const low = project(cameraFor({ ...OPENING_SHOT, angle: 'low' })), high = project(cameraFor({ ...OPENING_SHOT, angle: 'high' }))
  expect(low.horizon).toBeGreaterThan(high.horizon)
  for (const size of SIZES) expect(project(cameraFor({ ...OPENING_SHOT, size })).layer(0).visible, size).toBe(true)
  // A dolly zoom keeps the person the same size while the street behind shrinks.
  const [from, to] = moveFrom(OPENING_SHOT, 'vertigo')
  for (const amount of [0, 0.3, 0.7, 1]) expect(scaleAt(blend(from, to, amount), 0)).toBeCloseTo(scaleAt(from, 0), 2)
  expect(scaleAt(to, STREET)).toBeLessThan(scaleAt(from, STREET) / 2)
  expect(graded('#4466cc', 'mono')).toMatch(/^#(..)\1\1$/)
  for (const lesson of LESSONS) for (const slug of lesson.films) expect(FILM_LOOKS[slug], slug).toBeTruthy()
})

test('each choice in the cinematography guide changes the shot and explains itself', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/cinematography')
  const scene = page.getByRole('img', { name: /yellow coat, head to toe/ })
  await expect(scene).toBeVisible()
  const light = page.getByRole('region', { name: 'Where is the light?' })
  await light.getByRole('button', { name: 'Behind' }).focus()
  await page.keyboard.press('Enter')
  await expect(light.getByRole('button', { name: 'Behind' })).toHaveAttribute('aria-pressed', 'true')
  await expect(light.getByText('A dark shape with a bright edge.')).toBeVisible()
  await expect(page.getByRole('img', { name: /close-up of a woman’s face.*from behind/ })).toBeVisible()
  await page.getByRole('region', { name: 'What is colour grading?' }).getByRole('button', { name: 'Black and white' }).click()
  await expect(page.getByRole('img', { name: /with no colour/ })).toBeVisible()
  await page.getByRole('region', { name: 'Does the camera move?' }).getByRole('button', { name: 'Dolly zoom' }).click()
  await expect(page.getByText('the world falls away behind her')).toBeVisible()
  await page.getByRole('button', { name: 'Start again' }).click()
  await expect(scene).toBeVisible()
  await expect(page.getByRole('link', { name: /^Jaws 1975/ })).toHaveAttribute('href', '/movies/jaws')
})

test('the shot stays in view on a phone while the lessons scroll', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/cinematography')
  await page.locator('#framing').scrollIntoViewIfNeeded()
  await page.getByRole('button', { name: 'At the edge' }).click()
  await expect(page.locator('.shot-scene')).toBeInViewport({ ratio: 0.95 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})
