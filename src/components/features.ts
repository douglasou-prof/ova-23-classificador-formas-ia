export type ClassId = 'circulo' | 'quadrado' | 'triangulo'

export const CLASS_IDS: ClassId[] = ['circulo', 'quadrado', 'triangulo']

export const FEATURE_LABELS = [
  'Razão de aspecto',
  'Densidade de tinta',
  'Preenchimento',
  'Simetria ↔',
  'Simetria ↕',
  'Cantos',
]

export const FEATURE_WEIGHTS = [1.4, 1.0, 1.1, 0.8, 0.8, 1.3]

const SIZE = 64

export function extractFeatures(source: HTMLCanvasElement): number[] | null {
  const off = document.createElement('canvas')
  off.width = SIZE
  off.height = SIZE
  const ctx = off.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null

  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, SIZE, SIZE)
  ctx.drawImage(source, 0, 0, SIZE, SIZE)

  const data = ctx.getImageData(0, 0, SIZE, SIZE).data
  const mask = new Uint8Array(SIZE * SIZE)

  let ink = 0
  let minX = SIZE
  let minY = SIZE
  let maxX = -1
  let maxY = -1

  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const index = (y * SIZE + x) * 4
      const r = data[index]
      const g = data[index + 1]
      const b = data[index + 2]
      const a = data[index + 3] / 255
      const luminance = (0.299 * r + 0.587 * g + 0.114 * b) * a + 255 * (1 - a)
      if (luminance < 150) {
        mask[y * SIZE + x] = 1
        ink++
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
  }

  if (ink < 25 || maxX < minX || maxY < minY) return null

  const bw = maxX - minX + 1
  const bh = maxY - minY + 1
  if (bw < 5 || bh < 5) return null

  const ratio = bw / bh
  const aspect = 0.5 + 0.5 * Math.tanh(Math.log(ratio))

  const densityRaw = ink / (bw * bh)
  const density = Math.min(1, densityRaw / 0.8)

  // Preenchimento x contorno: tinta na região central do desenho
  const cx0 = minX + Math.floor(bw * 0.32)
  const cx1 = minX + Math.ceil(bw * 0.68)
  const cy0 = minY + Math.floor(bh * 0.32)
  const cy1 = minY + Math.ceil(bh * 0.68)
  let interiorInk = 0
  let interiorTotal = 0
  for (let y = cy0; y < cy1; y++) {
    for (let x = cx0; x < cx1; x++) {
      interiorTotal++
      if (mask[y * SIZE + x]) interiorInk++
    }
  }
  const interiorDensity = interiorTotal > 0 ? interiorInk / interiorTotal : 0
  const fill = Math.max(0, Math.min(1, interiorDensity / Math.max(densityRaw, 0.04) / 1.2))

  const symH = symmetry(mask, minX, minY, bw, bh, 'h')
  const symV = symmetry(mask, minX, minY, bw, bh, 'v')
  const corners = estimateCorners(mask, minX, minY, bw, bh)

  return [
    clamp01(aspect),
    clamp01(density),
    clamp01(fill),
    clamp01(symH),
    clamp01(symV),
    clamp01(corners / 6),
  ]
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value))
}

function symmetry(
  mask: Uint8Array,
  minX: number,
  minY: number,
  bw: number,
  bh: number,
  axis: 'h' | 'v',
): number {
  let intersection = 0
  let union = 0
  for (let y = 0; y < bh; y++) {
    for (let x = 0; x < bw; x++) {
      const a = mask[(minY + y) * SIZE + (minX + x)]
      const mx = axis === 'h' ? bw - 1 - x : x
      const my = axis === 'v' ? bh - 1 - y : y
      const b = mask[(minY + my) * SIZE + (minX + mx)]
      if (a || b) union++
      if (a && b) intersection++
    }
  }
  return union === 0 ? 0 : intersection / union
}

/**
 * Estima o número de "cantos" usando o contorno externo do desenho:
 * 1) pega os pixels de borda; 2) mantém, por ângulo, o ponto mais distante do centro;
 * 3) mede a mudança de direção ao longo do contorno e conta as mudanças bruscas.
 */
function estimateCorners(
  mask: Uint8Array,
  minX: number,
  minY: number,
  bw: number,
  bh: number,
): number {
  const boundary: Array<{ x: number; y: number }> = []
  let sumX = 0
  let sumY = 0

  for (let y = minY; y <= minY + bh - 1; y++) {
    for (let x = minX; x <= minX + bw - 1; x++) {
      if (!mask[y * SIZE + x]) continue
      const up = y > 0 ? mask[(y - 1) * SIZE + x] : 0
      const down = y < SIZE - 1 ? mask[(y + 1) * SIZE + x] : 0
      const left = x > 0 ? mask[y * SIZE + (x - 1)] : 0
      const right = x < SIZE - 1 ? mask[y * SIZE + (x + 1)] : 0
      if (!up || !down || !left || !right) {
        boundary.push({ x, y })
        sumX += x
        sumY += y
      }
    }
  }

  if (boundary.length < 16) return 0

  const cx = sumX / boundary.length
  const cy = sumY / boundary.length
  const bins = 72
  const best: Array<{ x: number; y: number; r: number } | null> = new Array(bins).fill(null)

  for (const point of boundary) {
    const dx = point.x - cx
    const dy = point.y - cy
    const angle = (Math.atan2(dy, dx) + Math.PI * 2) % (Math.PI * 2)
    const bin = Math.min(bins - 1, Math.floor((angle / (Math.PI * 2)) * bins))
    const r = Math.hypot(dx, dy)
    const current = best[bin]
    if (!current || r > current.r) best[bin] = { x: point.x, y: point.y, r }
  }

  const raw = best.filter((point): point is { x: number; y: number; r: number } => point !== null)
  if (raw.length < 16) return 0

  // Suaviza o contorno para reduzir o "serrilhado" dos pixels
  const n = raw.length
  const contour = raw.map((point, index) => {
    const before = raw[(index - 1 + n) % n]
    const after = raw[(index + 1) % n]
    return { x: (before.x + point.x + after.x) / 3, y: (before.y + point.y + after.y) / 3 }
  })

  const k = 4
  let corners = 0
  let inCorner = false

  for (let i = 0; i < n; i++) {
    const p0 = contour[(i - k + n) % n]
    const p1 = contour[i]
    const p2 = contour[(i + k) % n]
    const v1x = p1.x - p0.x
    const v1y = p1.y - p0.y
    const v2x = p2.x - p1.x
    const v2y = p2.y - p1.y
    const angle = Math.abs(Math.atan2(v1x * v2y - v1y * v2x, v1x * v2x + v1y * v2y))
    if (angle > 1.2) {
      if (!inCorner) corners++
      inCorner = true
    } else {
      inCorner = false
    }
  }

  return Math.min(corners, 8)
}

export function meanVector(vectors: number[][]): number[] {
  const size = vectors[0]?.length ?? 0
  const result = new Array(size).fill(0)
  for (const vector of vectors) {
    for (let i = 0; i < size; i++) result[i] += vector[i]
  }
  return result.map((value) => value / Math.max(vectors.length, 1))
}

export function weightedDistance(a: number[], b: number[]): number {
  let sum = 0
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    const diff = a[i] - b[i]
    sum += FEATURE_WEIGHTS[i] * diff * diff
  }
  return Math.sqrt(sum)
}

export type Prediction = {
  label: ClassId
  confidence: number
  probs: Array<{ label: ClassId; value: number }>
  distances: Array<{ label: ClassId; value: number }>
}

export function classify(
  features: number[],
  prototypes: Partial<Record<ClassId, number[]>>,
  tau = 0.16,
): Prediction | null {
  const entries = CLASS_IDS.filter((id) => prototypes[id]).map((id) => ({
    id,
    distance: weightedDistance(features, prototypes[id] as number[]),
  }))
  if (entries.length === 0) return null

  const scores = entries.map((entry) => Math.exp(-entry.distance / tau))
  const sum = scores.reduce((total, value) => total + value, 0)
  const probs = entries
    .map((entry, index) => ({ label: entry.id, value: scores[index] / sum }))
    .sort((a, b) => b.value - a.value)

  return {
    label: probs[0].label,
    confidence: probs[0].value,
    probs,
    distances: entries.map((entry) => ({ label: entry.id, value: entry.distance })),
  }
}

export function makeThumbnail(source: HTMLCanvasElement): string {
  const off = document.createElement('canvas')
  off.width = 64
  off.height = 64
  const ctx = off.getContext('2d')
  if (!ctx) return ''
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, 64, 64)
  ctx.drawImage(source, 0, 0, 64, 64)
  return off.toDataURL('image/png')
}
