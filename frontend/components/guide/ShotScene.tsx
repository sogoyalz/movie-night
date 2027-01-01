'use client'

import type { CSSProperties, ReactNode } from 'react'
import { graded, project, STAGE, STREET, type Camera, type Shot } from '@/lib/camera'
import { Lamp, PAINT, Person, Posts, Skyline, Street } from './SceneArt'

const SCALE = 'scale(.01)'
const wide = STAGE.width * 3

/** The street, drawn from wherever the camera stands. */
export function ShotScene({ camera, light, grade, label }: { camera: Camera; light: Shot['light']; grade: Shot['grade']; label: string }) {
  const view = project(camera)
  const colours = Object.fromEntries(Object.entries(PAINT).map(([name, hex]) => [`--scene-${name}`, graded(hex, grade)])) as CSSProperties
  const ground = (left: number, right: number, from: number, to: number) => {
    const close = Math.max(from, view.near)
    if (close >= to) return ''
    return [view.at(left, 0, to), view.at(right, 0, to), view.at(right, 0, close), view.at(left, 0, close)].map(point => point.map(n => n.toFixed(2)).join(',')).join(' ')
  }
  const placed = (z: number, art: ReactNode, name: string) => {
    const layer = view.layer(z)
    if (!layer.visible) return null
    return <g filter={layer.blur ? `url(#scene-blur-${name})` : undefined}>
      {layer.blur > 0 && <filter id={`scene-blur-${name}`} filterUnits="userSpaceOnUse" x={-20} y={-20} width={STAGE.width + 40} height={STAGE.height + 40} colorInterpolationFilters="sRGB"><feGaussianBlur stdDeviation={layer.blur} /></filter>}
      <g transform={layer.transform}><g transform={SCALE}>{art}</g></g>
    </g>
  }
  const bar = { x: (STAGE.width - view.width) / 2, y: (STAGE.height - view.height) / 2 }
  return <svg className="shot-scene" viewBox={`0 0 ${STAGE.width} ${STAGE.height}`} role="img" aria-label={label} style={colours}>
    <defs>
      <linearGradient id="scene-sky" gradientUnits="userSpaceOnUse" x1={0} x2={0} y1={view.horizon - 100} y2={view.horizon}><stop offset={0} stopColor="var(--scene-sky-top)" /><stop offset={0.55} stopColor="var(--scene-sky-middle)" /><stop offset={1} stopColor="var(--scene-sky-low)" /></linearGradient>
      <radialGradient id="scene-glow"><stop offset={0} stopColor="var(--scene-lamp)" stopOpacity={0.75} /><stop offset={0.35} stopColor="var(--scene-door)" stopOpacity={0.3} /><stop offset={1} stopColor="var(--scene-door)" stopOpacity={0} /></radialGradient>
    </defs>
    <g transform={camera.lean ? `rotate(${camera.lean.toFixed(2)} ${STAGE.width / 2} ${STAGE.height / 2})` : undefined}>
      <rect x={-STAGE.width} y={-200} width={wide} height={400} fill="url(#scene-sky)" />
      {placed(70, <Skyline />, 'far')}
      <rect x={-STAGE.width} y={view.horizon} width={wide} height={500} fill="var(--scene-road)" />
      <polygon points={ground(-90, 90, STREET - 2.4, STREET)} fill="var(--scene-pavement)" />
      <polygon points={ground(-90, 90, STREET - 2.7, STREET - 2.4)} fill="var(--scene-kerb)" />
      {placed(STREET, <Street />, 'street')}
      <polygon points={ground(-3.3, 3.3, 1.4, STREET)} fill="var(--scene-door)" opacity={0.13} />
      {[-2.6, -1.56, -0.52, 0.52, 1.56, 2.6].map(x => <polygon key={x} points={ground(x - 0.27, x + 0.27, 1.9, STREET - 3.2)} fill="var(--scene-stripe)" opacity={0.62} />)}
      <polygon points={ground(-60, 60, 1.1, 1.3)} fill="var(--scene-kerb)" />
      <polygon points={ground(-60, 60, -30, 1.1)} fill="var(--scene-pavement)" />
      {[-4, -3, -2, -1, 0, 1, 2, 3, 4].map(x => <polygon key={x} points={ground(x + 0.49, x + 0.51, -30, 1.1)} fill="var(--scene-road)" opacity={0.5} />)}
      {[-3, -2, -1, 0].map(z => <polygon key={z} points={ground(-20, 20, z, z + 0.02)} fill="var(--scene-road)" opacity={0.5} />)}
      {placed(0.9, <g transform="translate(215 0)"><Lamp /></g>, 'lamp')}
      {placed(0, <Person light={light} />, 'person')}
      {placed(-1.3, <Posts />, 'posts')}
    </g>
    <path className="shot-bars" fillRule="evenodd" d={`M-1-1H${STAGE.width + 1}V${STAGE.height + 1}H-1ZM${bar.x.toFixed(2)} ${bar.y.toFixed(2)}v${view.height.toFixed(2)}h${view.width.toFixed(2)}v${(-view.height).toFixed(2)}Z`} />
  </svg>
}
