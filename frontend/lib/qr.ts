/**
 * QR codes for invite links, drawn in the browser so an invite never leaves the page.
 * Byte mode, error correction level M, versions 1 to 10 (up to 213 bytes).
 */
const TOTAL = [26, 44, 70, 100, 134, 172, 196, 242, 292, 346]
const CHECK = [10, 16, 26, 18, 24, 16, 18, 22, 22, 26]
const BLOCKS = [1, 1, 1, 2, 2, 4, 4, 4, 5, 5]
const ALIGN = [[], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]]

const EXP: number[] = []
const LOG: number[] = []
for (let i = 0, value = 1; i < 255; i++) { EXP[i] = value; LOG[value] = i; value <<= 1; if (value > 255) value ^= 0x11d }
const times = (a: number, b: number) => a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0

function checkBytes(data: number[], count: number) {
  let generator = [1]
  for (let i = 0; i < count; i++) {
    const next: number[] = Array(generator.length + 1).fill(0)
    generator.forEach((term, at) => { next[at] ^= term; next[at + 1] ^= times(term, EXP[i]) })
    generator = next
  }
  const rest = [...data, ...Array(count).fill(0)]
  for (let i = 0; i < data.length; i++) { const lead = rest[i]; if (lead) generator.forEach((term, at) => { rest[i + at] ^= times(term, lead) }) }
  return rest.slice(data.length)
}

function codewords(bytes: number[], version: number) {
  const at = version - 1
  const capacity = TOTAL[at] - CHECK[at] * BLOCKS[at]
  const bits: number[] = []
  const push = (value: number, length: number) => { for (let i = length - 1; i >= 0; i--) bits.push(value >> i & 1) }
  push(4, 4); push(bytes.length, version < 10 ? 8 : 16)
  bytes.forEach(byte => push(byte, 8))
  push(0, Math.min(4, capacity * 8 - bits.length))
  while (bits.length % 8) bits.push(0)
  const data: number[] = []
  for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2))
  for (let pad = 0; data.length < capacity; pad++) data.push(pad % 2 ? 0x11 : 0xec)
  const short = Math.floor(capacity / BLOCKS[at])
  const longFrom = BLOCKS[at] - capacity % BLOCKS[at]
  let start = 0
  const blocks = Array.from({ length: BLOCKS[at] }, (_, i) => data.slice(start, start += short + (i >= longFrom ? 1 : 0)))
  const checks = blocks.map(block => checkBytes(block, CHECK[at]))
  const weave = (rows: number[][]) => Array.from({ length: Math.max(...rows.map(row => row.length)) }, (_, i) => rows.flatMap(row => i < row.length ? [row[i]] : [])).flat()
  return [...weave(blocks), ...weave(checks)]
}

const MASKS: ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0, (_, y) => y % 2 === 0, x => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0, (x, y) => x * y % 2 + x * y % 3 === 0,
  (x, y) => (x * y % 2 + x * y % 3) % 2 === 0, (x, y) => ((x + y) % 2 + x * y % 3) % 2 === 0,
]

/** Lower is easier for a camera to read. */
function penalty(grid: boolean[][]) {
  const size = grid.length
  let score = 0
  const lines = [...grid, ...grid.map((_, x) => grid.map(row => row[x]))]
  for (const line of lines) {
    let run = 1
    for (let i = 1; i <= size; i++) {
      if (i < size && line[i] === line[i - 1]) run++
      else { if (run >= 5) score += run - 2; run = 1 }
    }
    const text = line.map(Number).join('')
    for (let i = 0; i + 11 <= size; i++) if (['10111010000', '00001011101'].includes(text.slice(i, i + 11))) score += 40
  }
  for (let y = 1; y < size; y++) for (let x = 1; x < size; x++) if (grid[y][x] === grid[y - 1][x] && grid[y][x] === grid[y][x - 1] && grid[y][x] === grid[y - 1][x - 1]) score += 3
  const dark = grid.flat().filter(Boolean).length / (size * size)
  return score + Math.floor(Math.abs(dark - .5) * 20) * 10
}

/** Rows of dark (true) and light modules, or null when the text is too long. */
export function qrCode(text: string): boolean[][] | null {
  const bytes = [...new TextEncoder().encode(text)]
  const version = TOTAL.findIndex((total, i) => total - CHECK[i] * BLOCKS[i] >= bytes.length + (i < 9 ? 2 : 3)) + 1
  if (!version) return null
  const size = 17 + version * 4
  const grid: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false))
  const fixed: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false))
  const set = (x: number, y: number, dark: boolean) => { if (x >= 0 && y >= 0 && x < size && y < size) { grid[y][x] = dark; fixed[y][x] = true } }
  for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0) }
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
    const ring = Math.max(Math.abs(dx), Math.abs(dy)); set(cx + dx, cy + dy, ring !== 2 && ring !== 4)
  }
  const align = ALIGN[version - 1]
  const last = align.length - 1
  align.forEach((cy, row) => align.forEach((cx, column) => {
    if ((row === 0 && (column === 0 || column === last)) || (row === last && column === 0)) return
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1)
  }))
  const format = (mask: number) => {
    let rest = mask // Level M is 00, so only the mask remains.
    for (let i = 0; i < 10; i++) rest = rest << 1 ^ (rest >> 9) * 0x537
    const bits = (mask << 10 | rest) ^ 0x5412
    const bit = (i: number) => (bits >> i & 1) === 1
    for (let i = 0; i <= 5; i++) set(8, i, bit(i))
    set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8))
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i))
    for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i))
    for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i))
    set(8, size - 8, true)
  }
  format(0)
  if (version >= 7) {
    let rest = version
    for (let i = 0; i < 12; i++) rest = rest << 1 ^ (rest >> 11) * 0x1f25
    const bits = version << 12 | rest
    for (let i = 0; i < 18; i++) { const dark = (bits >> i & 1) === 1; const a = size - 11 + i % 3; const b = Math.floor(i / 3); set(a, b, dark); set(b, a, dark) }
  }
  const stream = codewords(bytes, version)
  let index = 0
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5
    for (let step = 0; step < size; step++) for (let j = 0; j < 2; j++) {
      const x = right - j
      const y = (right + 1 & 2) === 0 ? size - 1 - step : step
      if (!fixed[y][x] && index < stream.length * 8) { grid[y][x] = (stream[index >> 3] >> 7 - (index & 7) & 1) === 1; index++ }
    }
  }
  const apply = (mask: number) => { for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!fixed[y][x] && MASKS[mask](x, y)) grid[y][x] = !grid[y][x] }
  let best = 0
  let lowest = Infinity
  MASKS.forEach((_, mask) => { apply(mask); format(mask); const score = penalty(grid); if (score < lowest) { best = mask; lowest = score } apply(mask) })
  apply(best); format(best)
  return grid
}
