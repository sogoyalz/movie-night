/**
 * The camera behind the cinematography guide. The street scene is measured in
 * metres and seen through a real pinhole camera, so a long lens truly flattens
 * the background and a low camera truly lowers the horizon.
 */
export const SIZES = ['wide', 'full', 'medium', 'close', 'detail'] as const
export const ANGLES = ['low', 'eye', 'high', 'tilted'] as const
export const LENSES = ['wide-lens', 'normal', 'long'] as const
export const FOCUSES = ['deep', 'person', 'street'] as const
export const LIGHTS = ['front', 'side', 'behind', 'below'] as const
export const GRADES = ['balanced', 'raw', 'warm', 'cold', 'teal-orange', 'faded', 'mono'] as const
export const FRAMINGS = ['middle', 'third', 'edge'] as const
export const SHAPES = ['tv', 'cinema', 'scope', 'square'] as const
export const MOVES = ['push', 'zoom', 'vertigo', 'track'] as const

export interface Shot {
  size: typeof SIZES[number]; angle: typeof ANGLES[number]; lens: typeof LENSES[number]; focus: typeof FOCUSES[number]
  light: typeof LIGHTS[number]; grade: typeof GRADES[number]; framing: typeof FRAMINGS[number]; shape: typeof SHAPES[number]
}
export type Move = typeof MOVES[number]

export const OPENING_SHOT: Shot = { size: 'full', angle: 'eye', lens: 'normal', focus: 'deep', light: 'side', grade: 'balanced', framing: 'third', shape: 'cinema' }

/** What the camera is doing, as numbers that can be blended from one shot to the next. */
export interface Camera {
  /** Metres of the person's surroundings that fit in the picture's height. */ seen: number
  /** Focal length, in picture heights. */ lens: number
  /** Height, in metres, at the middle of the picture. */ aim: number
  /** Slope of the camera above or below the person. */ slope: number
  /** Degrees the picture leans. */ lean: number
  /** Where the person stands, as a share of the picture's width from its middle. */ across: number
  /** Metres the camera has moved sideways. */ aside: number
  /** Opening of the lens, in metres: larger blurs more. */ opening: number
  /** Metres from the person to the sharp part. */ sharp: number
  /** Width of the picture divided by its height. */ shape: number
}

const SIZE: Record<Shot['size'], [seen: number, aim: number]> = { wide: [6.2, 2.1], full: [2.35, 0.95], medium: [1.02, 1.36], close: [0.44, 1.6], detail: [0.085, 1.632] }
const SLOPE: Record<Shot['angle'], number> = { low: -0.34, eye: 0, high: 0.5, tilted: -0.04 }
const LENS: Record<Shot['lens'], number> = { 'wide-lens': 0.85, normal: 2, long: 5 }
const ACROSS: Record<Shot['framing'], number> = { middle: 0, third: -0.167, edge: -0.36 }
export const SHAPE: Record<Shot['shape'], number> = { tv: 4 / 3, cinema: 1.85, scope: 2.39, square: 1 }
/** Metres from the person to the cinema across the road. */
export const STREET = 18

export function cameraFor(shot: Shot): Camera {
  const [seen, aim] = SIZE[shot.size]
  return {
    seen, aim, slope: SLOPE[shot.angle], lens: LENS[shot.lens], lean: shot.angle === 'tilted' ? -11 : 0, across: ACROSS[shot.framing], aside: 0,
    opening: shot.focus === 'deep' ? 0 : 0.07, sharp: shot.focus === 'street' ? STREET : 0, shape: SHAPE[shot.shape],
  }
}

/** Where a camera move begins and ends. */
export function moveFrom(shot: Shot, move: Move): [Camera, Camera] {
  const now = { ...cameraFor(shot), slope: 0, lean: 0, across: 0 }
  const far = { ...now, seen: 3.4, aim: 1.25, lens: 1.5 }
  // Closer by walking: the distance shrinks and the lens stays the same.
  if (move === 'push') return [far, { ...far, seen: 0.8, aim: 1.45 }]
  // Closer by zooming: the camera stays put, so the lens grows as the view shrinks.
  if (move === 'zoom') return [far, { ...far, seen: 0.8, aim: 1.45, lens: 1.5 * 3.4 / 0.8 }]
  // Both at once, in opposite directions: the person stays the same size.
  if (move === 'vertigo') return [{ ...far, seen: 1, aim: 1.38, lens: 7 }, { ...far, seen: 1, aim: 1.38, lens: 0.8 }]
  return [{ ...far, seen: 2.35, aim: 0.95, aside: -1.1 }, { ...far, seen: 2.35, aim: 0.95, aside: 1.1 }]
}

const PROPORTIONAL = new Set<keyof Camera>(['seen', 'lens'])
export function blend(from: Camera, to: Camera, amount: number): Camera {
  const result = { ...from }
  for (const key of Object.keys(from) as (keyof Camera)[]) {
    result[key] = PROPORTIONAL.has(key) ? from[key] * (to[key] / from[key]) ** amount : from[key] + (to[key] - from[key]) * amount
  }
  return result
}

/** The stage is always 16:9 and 100 units high; the picture sits inside it. */
export const STAGE = { width: 1600 / 9, height: 100 }

export function project(camera: Camera) {
  const height = Math.min(STAGE.height, STAGE.width / camera.shape)
  const width = height * camera.shape
  const lens = camera.lens * height
  const distance = camera.lens * camera.seen
  // Near the ground or high above the roofs, a camera can go no further.
  const eye = Math.min(14, Math.max(0.12, camera.aim + camera.slope * distance))
  const middle = { x: STAGE.width / 2 + camera.across * width, y: STAGE.height / 2 }
  const horizon = middle.y + lens * (camera.aim - eye) / distance
  const depth = (z: number) => z + distance
  const at = (x: number, y: number, z: number): [number, number] => {
    const scale = lens / depth(z)
    return [middle.x + (x - camera.aside) * scale + camera.aside * lens / distance, horizon - (y - eye) * scale]
  }
  const layer = (z: number) => {
    const visible = depth(z) > 0.05
    const scale = visible ? lens / depth(z) : 0
    const [x, y] = at(0, 0, z)
    const blur = visible ? Math.min(7, camera.opening * lens * Math.abs(1 / depth(camera.sharp) - 1 / depth(z))) : 0
    return { visible, transform: `translate(${x.toFixed(3)} ${y.toFixed(3)}) scale(${scale.toFixed(5)})`, blur: blur < 0.12 ? 0 : Number(blur.toFixed(2)) }
  }
  return { width, height, distance, horizon, at, layer, near: 0.4 - distance }
}

type Rgb = [number, number, number]
const read = (hex: string): Rgb => [1, 3, 5].map(start => parseInt(hex.slice(start, start + 2), 16) / 255) as Rgb
const write = (rgb: Rgb) => `#${rgb.map(value => Math.round(Math.min(1, Math.max(0, value)) * 255).toString(16).padStart(2, '0')).join('')}`

interface Look { colour: number; contrast: number; lift: number; shadows: Rgb; highlights: Rgb }
const LOOKS: Record<Shot['grade'], Look> = {
  raw: { colour: 0.38, contrast: 0.52, lift: 0.15, shadows: [0, 0, 0], highlights: [0, 0, 0] },
  balanced: { colour: 1, contrast: 1, lift: 0, shadows: [0, 0, 0], highlights: [0, 0, 0] },
  warm: { colour: 0.95, contrast: 1, lift: 0.01, shadows: [0.14, 0.01, -0.12], highlights: [0.14, 0.03, -0.16] },
  cold: { colour: 0.55, contrast: 1.05, lift: 0, shadows: [-0.07, 0.01, 0.09], highlights: [-0.16, -0.02, 0.1] },
  'teal-orange': { colour: 0.9, contrast: 1.18, lift: 0, shadows: [-0.17, 0.09, 0.05], highlights: [0.16, 0, -0.14] },
  faded: { colour: 0.42, contrast: 0.72, lift: 0.14, shadows: [0.05, 0.02, 0.06], highlights: [0.05, 0.02, -0.05] },
  mono: { colour: 0, contrast: 1.2, lift: 0, shadows: [0, 0, 0], highlights: [0, 0, 0] },
}

/** Grades one colour the way a colourist does: strength, contrast, then shadows and highlights apart. */
export function graded(hex: string, grade: Shot['grade']): string {
  const look = LOOKS[grade]
  const source = read(hex)
  const light = source[0] * 0.2126 + source[1] * 0.7152 + source[2] * 0.0722
  return write(source.map((value, channel) => {
    const coloured = light + (value - light) * look.colour
    return (coloured - 0.4) * look.contrast + 0.4 + look.lift + look.shadows[channel] * (1 - light) ** 2 + look.highlights[channel] * light
  }) as Rgb)
}
