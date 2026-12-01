/**
 * Reversible Hermite C2 playhead + critically damped rack slide physics,
 * adapted from interactive-garment-starter for TypeScript/React.
 */
export interface GarmentControllerOptions {
  frameCount?: number
  durationMs?: number
  returnDurationMs?: number
  endpointWindow?: number
  onFrame?: (frame: number, position: number) => void
}

type Segment =
  | { kind: 'brake'; start: number; velocity: number; duration: number; elapsed: number }
  | { kind: 'turn'; start: number; velocity: number; duration: number; elapsed: number }

export class GarmentController {
  frameCount: number
  durationMs: number
  returnDurationMs: number
  endpointWindow: number
  onFrame: (frame: number, position: number) => void
  position = 0
  target: 0 | 1 = 0
  frame = 0
  velocity = 0
  segment: Segment | null = null

  constructor({
    frameCount = 30,
    durationMs = 360,
    returnDurationMs = 420,
    endpointWindow = 0.22,
    onFrame = () => {},
  }: GarmentControllerOptions = {}) {
    this.frameCount = Math.max(2, frameCount)
    this.durationMs = durationMs
    this.returnDurationMs = returnDurationMs
    this.endpointWindow = endpointWindow
    this.onFrame = onFrame
  }

  setTarget(target: 0 | 1, { immediate = false }: { immediate?: boolean } = {}) {
    if (immediate) {
      this.target = target
      this.position = target
      this.velocity = 0
      this.segment = null
      this.emit(true)
      return
    }
    if (target === this.target) return
    this.target = target
    if (this.velocity * (target - this.position) < 0) {
      const room = this.velocity > 0 ? 1 - this.position : this.position
      const duration = Math.min(32, (2 * room) / Math.max(1e-6, Math.abs(this.velocity)))
      this.segment = { kind: 'brake', start: this.position, velocity: this.velocity, duration, elapsed: 0 }
    } else {
      this.tween()
    }
  }

  private tween() {
    const distance = Math.abs(this.target - this.position)
    if (distance < 1e-6) {
      this.position = this.target
      this.velocity = 0
      this.segment = null
      return
    }
    const full = this.target === 1 ? this.durationMs : this.returnDurationMs
    let duration = Math.max(80, full * Math.sqrt(distance))
    if (this.velocity) {
      duration = Math.min(duration, (3 * distance) / Math.abs(this.velocity))
    }
    this.segment = { kind: 'turn', start: this.position, velocity: this.velocity, duration, elapsed: 0 }
  }

  step(deltaMs: number): boolean {
    let remaining = Math.min(Math.max(0, deltaMs), 50)
    while (this.segment && remaining > 0) {
      const s = this.segment
      const dt = Math.min(remaining, s.duration - s.elapsed)
      s.elapsed += dt
      remaining -= dt
      const t = s.duration > 0 ? s.elapsed / s.duration : 1
      if (s.kind === 'brake') {
        this.position = s.start + s.velocity * s.duration * (t - (t * t) / 2)
        this.velocity = s.velocity * (1 - t)
      } else {
        const delta = this.target - s.start
        const tangent = s.velocity * s.duration
        this.position = s.start + delta * (3 * t * t - 2 * t * t * t) + tangent * (t * t * t - 2 * t * t + t)
        this.velocity = (delta * (6 * t - 6 * t * t) + tangent * (3 * t * t - 4 * t + 1)) / s.duration
        const edge = this.endpointWindow
        if (edge > 0) {
          const taper = (u: number) => (u < edge ? u * u * Math.pow(1 - u / edge, 3) : 0)
          const slope = (u: number) => (u < edge ? u * Math.pow(1 - u / edge, 2) * (2 - (5 * u) / edge) : 0)
          const startC = -3 * delta + 2 * tangent
          const endC = 3 * delta - tangent
          this.position += startC * taper(t) + endC * taper(1 - t)
          this.velocity += (startC * slope(t) - endC * slope(1 - t)) / s.duration
        }
      }
      this.position = Math.max(0, Math.min(1, this.position))
      if (s.elapsed >= s.duration) {
        this.velocity = 0
        if (s.kind === 'brake') this.tween()
        else {
          this.position = this.target
          this.segment = null
        }
      }
    }
    this.emit(false)
    return Boolean(this.segment)
  }

  private emit(force: boolean) {
    const next = Math.round(this.position * (this.frameCount - 1))
    if (force || next !== this.frame || this.segment !== null) {
      this.frame = next
      this.onFrame(next, this.position)
    }
  }
}

export function rackPositions({
  count,
  width,
  garmentWidth,
  active = -1,
  profileHalfRatio = 0.14,
  frontHalfRatio = 0.44,
  minimumSpread = 14,
}: {
  count: number
  width: number
  garmentWidth: number
  active?: number
  profileHalfRatio?: number
  frontHalfRatio?: number
  minimumSpread?: number
}): number[] {
  const inset = Math.min(90, width * 0.08)
  const usable = Math.max(100, width - inset * 2)
  const pitch = usable / count
  const rest = Array.from({ length: count }, (_, i) => inset + (i + 0.5) * pitch)
  if (active < 0 || active >= count || count === 1) return rest
  const profileHalf = garmentWidth * profileHalfRatio
  const gap = garmentWidth * (frontHalfRatio + profileHalfRatio) + 12
  const center = rest[active]
  const positions = [...rest]
  for (const direction of [-1, 1] as const) {
    const n = direction < 0 ? active : count - active - 1
    if (!n) continue
    const room = direction < 0 ? center - profileHalf - 16 : width - profileHalf - 16 - center
    const separation = Math.min(Math.max(gap, pitch + minimumSpread), Math.max(pitch, room))
    const neighborPitch = n > 1 ? Math.min(pitch, Math.max(28, (room - separation) / (n - 1))) : pitch
    for (let j = 1; j <= n; j++) {
      positions[active + direction * j] = center + direction * (separation + (j - 1) * neighborPitch)
    }
  }
  return positions
}

export function slideStep(
  position: number,
  velocity: number,
  target: number,
  deltaMs: number,
  omega = 15
): { position: number; velocity: number } {
  const dt = Math.min(Math.max(0, deltaMs), 50) / 1000
  const offset = position - target
  const term = velocity + omega * offset
  const decay = Math.exp(-omega * dt)
  const next = target + (offset + term * dt) * decay
  const nextVelocity = (velocity - omega * term * dt) * decay
  if (Math.abs(next - target) < 0.05 && Math.abs(nextVelocity) < 0.25) {
    return { position: target, velocity: 0 }
  }
  return { position: next, velocity: nextVelocity }
}
