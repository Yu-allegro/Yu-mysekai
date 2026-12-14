'use client'

import { isValidElement, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'

import {
  DESIGN_HEIGHT,
  PULL,
  SPRINGS,
  TEMPO_CSS,
  clamp,
  getGlassEngine,
  lerp,
  mixRgb,
  smooth,
  stepSpring,
  surfaceColorOf,
  type GlassView,
  type Rgb,
  type Spring,
} from './engine'

export type GlassMaterial = 'clear' | 'tinted'
export type GlassDroplet = 'none' | 'apart' | 'merged'

export type GlassOptics = {
  shadowSoftness?: number
  shadowOffset?: number
}

export type GlassLayerProps = {
  material?: GlassMaterial
  droplet?: GlassDroplet
  tint?: number
  disabled?: boolean
  swell?: boolean
  pulse?: unknown
  pulseHold?: number
  pull?: boolean
  optics?: GlassOptics
}

const PRESS_SCALE = 1.08
const HOVER_SCALE = 1.04
const HOVER_GROW = 0.08
const MAX_GROW_PX = 6
const DROPLET_GAP = 0.25
const PULSE = 0.16
const NOD_AT = 0.15
const PULSE_KICK = { x: 24, y: 20 }
const PULSE_BEND = { amount: 0.5, in: 30, out: 5, even: 4, back: 12 }

export const GLASS_CSS = `
${TEMPO_CSS}
@layer components{:where([data-glass-host]){position:relative;isolation:isolate}}
[data-glass-host]{-webkit-tap-highlight-color:transparent}
[data-glass-host][data-glass-ready]{background:transparent!important;border-color:transparent!important;box-shadow:none!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important}
@keyframes glass-in{from{opacity:0;filter:blur(3px);transform:translateY(4px)}}
[data-glass-in]{animation:glass-in var(--glass-swap-time,.38s) var(--glass-swap-ease,cubic-bezier(.2,.8,.2,1)) both}
@keyframes glass-letter{from{opacity:0;filter:blur(10px) brightness(0)}}
[data-glass-letter]{animation:glass-letter var(--glass-letter-time,.4s) var(--glass-letter-ease,ease-out) both;animation-delay:calc(var(--glass-c,0) * .01s)}
@keyframes glass-draw{from{stroke-dashoffset:25}}
[data-glass-draw]{stroke-dasharray:25;animation:glass-draw .42s cubic-bezier(.65,0,.35,1) .12s both}
@keyframes glass-spin{to{transform:rotate(1turn)}}
[data-glass-spin]{animation:glass-spin .8s linear infinite}
[data-glass-ready] [data-glass-fallback]{visibility:hidden}
@keyframes glass-fade{from{opacity:0}}
@keyframes glass-breathe{50%{opacity:.35}}
@media (prefers-reduced-motion:reduce){[data-glass-draw]{animation:none}[data-glass-in],[data-glass-letter]{animation:glass-fade .15s ease-out both}[data-glass-spin]{animation:glass-breathe 1.6s ease-in-out infinite}}
`

function sameLook(a: ReactNode, b: ReactNode): boolean {
  if (Object.is(a, b)) return true
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((item, i) => sameLook(item, b[i]))
  if (!isValidElement(a) || !isValidElement(b)) return false
  if (a.type !== b.type || a.key !== b.key) return false
  const pa = a.props as Record<string, unknown>
  const pb = b.props as Record<string, unknown>
  for (const key of new Set([...Object.keys(pa), ...Object.keys(pb)])) {
    const x = pa[key], y = pb[key]
    if (key === 'children') {
      if (!sameLook(x as ReactNode, y as ReactNode)) return false
    } else if (key === 'icon' || ((x === null || typeof x !== 'object') && typeof x !== 'function') || ((y === null || typeof y !== 'object') && typeof y !== 'function')) {
      if (!Object.is(x, y) && !(typeof x === 'function' && typeof y === 'function')) return false
    }
  }
  return true
}

export function GlassSwap({ children }: { children?: ReactNode }) {
  const [shown, setShown] = useState({ look: children, turn: 0 })
  const many = Array.isArray(children)
  if (!many && !sameLook(shown.look, children)) setShown({ look: children, turn: shown.turn + 1 })
  if (many) return <>{children.map((child, i) => <GlassSwap key={i}>{child}</GlassSwap>)}</>
  if (shown.turn === 0 || children === null || children === undefined || typeof children === 'boolean') return <>{children}</>
  if (typeof children === 'string' || typeof children === 'number') {
    const text = String(children)
    return (
      <>
        <span key={shown.turn} aria-hidden>
          {Array.from(text, (char, i) => (
            <span key={i} data-glass-letter="" style={{ '--glass-c': i } as CSSProperties}>
              {char}
            </span>
          ))}
        </span>
        <span className="sr-only">{text}</span>
      </>
    )
  }
  return <span key={shown.turn} data-glass-in="" style={{ display: 'inline-flex' }}>{children}</span>
}

export function GlassStyles() {
  return <style href="liquid-glass" precedence="default">{GLASS_CSS}</style>
}

export function GlassLayer({
  droplet = 'none',
  disabled = false,
  swell = true,
  pulse,
  pulseHold,
  pull = true,
  optics,
}: GlassLayerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const dropletRef = useRef(droplet)
  dropletRef.current = droplet
  const opticsRef = useRef(optics)
  opticsRef.current = optics
  const pokeRef = useRef<(() => void) | null>(null)
  useEffect(() => pokeRef.current?.(), [droplet, optics])
  const pulseRef = useRef<(() => void) | null>(null)
  const pulseHoldRef = useRef(pulseHold)
  pulseHoldRef.current = pulseHold
  const nodRef = useRef<(() => void) | null>(null)
  const lastDroplet = useRef(droplet)
  useEffect(() => {
    const from = lastDroplet.current
    lastDroplet.current = droplet
    if (from !== droplet && from !== 'none' && droplet !== 'none') nodRef.current?.()
  }, [droplet])
  const lastPulse = useRef(pulse)
  useEffect(() => {
    if (Object.is(lastPulse.current, pulse)) return
    lastPulse.current = pulse
    pulseRef.current?.()
  }, [pulse])

  useEffect(() => {
    const canvas = canvasRef.current
    const host = canvas?.parentElement
    const ctx = canvas?.getContext('2d')
    const engine = disabled ? null : getGlassEngine()
    if (!canvas || !host || !ctx || !engine) return

    let w = 0, h = 0, hasDroplet = false
    let corner: number | null = null
    let surface: Rgb = [1, 1, 1]
    let color: [Rgb, Rgb] = [[1, 1, 1], [1, 1, 1]]
    let border: [Rgb, Rgb] | null = null
    let colorT = 1, unpaintable = false, sampled = false
    let pressed = false, hovered = false, ready = false

    const press: Spring = { x: 0, v: 0 }
    const growX: Spring = { x: 0, v: 0 }
    const growY: Spring = { x: 0, v: 0 }
    const scale: Spring = { x: 1, v: 0 }
    const drop: Spring = { x: 0, v: 0 }
    let closing = 0, settle = 0, nod = 0, nodDue = false
    const playNod = () => {
      nodDue = false
      if (hovered) { growX.v += PULSE_KICK.x; growY.v += PULSE_KICK.y }
      else nod = PULSE
    }
    let bend = 0, bendFrom = 0, bent = '', unstretched = '', unstretchedAt = ''
    const setBend = (next: string) => {
      if (bent === next) return
      bent = next
      if (next) host.style.setProperty('--glass-bend', next)
      else host.style.removeProperty('--glass-bend')
    }
    const maxScale = () => 1 + (2 * MAX_GROW_PX) / Math.max(w, 1)

    const view: GlassView = {
      canvas,
      ctx,
      dirty: true,
      visible: false,
      button: swell,
      pull: pull && swell,
      grow: 1,
      step: (dt, still) => {
        if (still) {
          press.x = growX.x = growY.x = press.v = growX.v = growY.v = 0
          drop.x = hasDroplet && dropletRef.current === 'apart' ? 1 : 0
          drop.v = 0
          closing = drop.x ? 0 : 1
          bendFrom = hovered ? 1 : 0
          settle = nod = bend = 0
          nodDue = false
          setBend('')
          scale.x = view.grow = 1
          if (colorT !== 1) view.dirty = true
          colorT = 1
          return false
        }
        const greeting = settle > 0
        settle = Math.max(0, settle - dt)
        const nodding = nod > 0
        nod = Math.max(0, nod - dt)
        const hov = hovered || greeting || nodding ? 1 : 0
        const down = pressed || (swell && view.held === true) || greeting
        const target = down ? Math.min(PRESS_SCALE, maxScale()) : hov ? Math.min(HOVER_SCALE, maxScale()) : 1
        const a = stepSpring(press, down ? 1 : 0, SPRINGS.press, dt)
        const b = stepSpring(growX, hov, SPRINGS.hoverX, dt)
        const c = stepSpring(growY, hov, SPRINGS.hoverY, dt)
        const d = stepSpring(scale, target, SPRINGS.press, dt)
        const apart = dropletRef.current === 'apart' && view.visible && !pressed
        const e = hasDroplet ? stepSpring(drop, apart ? 1 : 0, apart ? SPRINGS.dropletOut : SPRINGS.dropletIn, dt) : false
        closing = clamp(closing + (apart ? -1 : 1) * dt * 12)
        if (nodDue && (apart || drop.x < NOD_AT)) playNod()
        bend = clamp(bend + ((greeting ? 1 : 0) - bend) * Math.min(1, dt * (greeting ? PULSE_BEND.in : PULSE_BEND.out)))
        if (!greeting && bend < 0.004) bend = 0
        bendFrom = clamp(bendFrom + (hov - bendFrom) * Math.min(1, dt * (hov > bendFrom ? PULSE_BEND.even : PULSE_BEND.back)))
        const by = bend * PULSE_BEND.amount * 2 * HOVER_GROW
        setBend(bend ? `${(1 + (by * (growX.x - bendFrom) * h) / Math.max(w, 1)).toFixed(4)} ${(1 + by * (growY.x - bendFrom)).toFixed(4)}` : '')
        view.grow = scale.x
        const fading = 1 - colorT > 0.004
        colorT = fading ? colorT + (1 - colorT) * Math.min(1, dt * 14) : 1
        return a || b || c || d || e || greeting || nodding || nodDue || bend > 0 || fading
      },
      lens: (refresh) => {
        if (refresh) {
          w = host.offsetWidth
          h = host.offsetHeight
          const style = getComputedStyle(host)
          const rStr = style.borderTopLeftRadius
          const px = rStr.endsWith('%') ? (Math.min(w, h) * parseFloat(rStr)) / 100 : parseFloat(rStr) || 0
          corner = px >= Math.min(w, h) / 2 - 0.5 ? null : px
          const hadDrop = hasDroplet
          hasDroplet = dropletRef.current !== 'none' && Array.prototype.some.call(host.children, (c: Element) => c.hasAttribute('data-glass-drop'))
          if (hasDroplet !== hadDrop) engine.wake()
          const s = engine.resolveColor(surfaceColorOf(host.parentElement))
          surface = [s[0], s[1], s[2]]

          const had = 'glassReady' in host.dataset
          const transition = host.style.transition
          host.style.transition = 'none'
          if (had) delete host.dataset.glassReady
          const st = getComputedStyle(host)
          const fill = engine.resolveColor(st.backgroundColor)
          const bw = st.borderTopStyle === 'solid' ? parseFloat(st.borderTopWidth) || 0 : 0
          const bc = engine.resolveColor(st.borderTopColor)
          const cannot = st.backgroundImage !== 'none' || (st.borderTopStyle !== 'solid' && st.borderTopStyle !== 'none')
          if (had) {
            host.dataset.glassReady = ''
            void getComputedStyle(host).backgroundColor
          }
          host.style.transition = transition
          const next = mixRgb(surface, [fill[0], fill[1], fill[2]], fill[3])
          const nextBorder: Rgb | null = bw > 0 && bc[3] > 0.02 ? mixRgb(next, [bc[0], bc[1], bc[2]], bc[3]) : null
          unpaintable = cannot || (fill[3] < 0.02 && !nextBorder)
          const now = sampled ? mixRgb(color[0], color[1], colorT) : next
          const nowBorder = sampled && border ? mixRgb(border[0], border[1], colorT) : (nextBorder ?? next)
          const changed = sampled && (now.some((v, i) => Math.abs(v - next[i]) > 0.004) || !!border !== !!nextBorder)
          color = [now, next]
          border = nextBorder ? [nowBorder, nextBorder] : null
          colorT = changed ? 0 : 1
          sampled = true
          if (changed) engine.wake()
        }
        if (w < 2 || h < 2) return null
        if (unpaintable) {
          if (ready) { ready = false; delete host.dataset.glassReady }
          return null
        }
        const p = clamp(press.x, -0.12, 1.15)
        const s = Math.max(0.5, scale.x)
        const k = lerp(1, Math.min(PRESS_SCALE, maxScale()), p) / s
        const grow = (h * HOVER_GROW) / s
        const t = hasDroplet ? clamp(drop.x, 0, 1.06) : 0
        const pullShift = h * (1 + DROPLET_GAP) * t
        const hy = (h / 2) * k + grow * growY.x
        const dropX = (w / 2 - h / 2) * k + grow * lerp(growX.x - growY.x, growX.x * 0.5, smooth(0, 0.15, t))
        const reach = Math.max((w / 2) * k + grow * growX.x, t > 0.001 ? dropX + hy : 0)
        const px = view.pulled?.sx ?? 1
        const py = view.pulled?.sy ?? 1
        const most = px === 1 && py === 1 ? 0 : Math.max(w, h) <= PULL.smallUntil ? PULL.smallStretchMax : PULL.stretchMax
        const o = opticsRef.current
        const softly = (swell ? 34 : 20.4) * Math.max(0.05, o?.shadowSoftness ?? 1) * 1.5
        const below = ((swell ? 22 : 11) * Math.max(0, o?.shadowOffset ?? 1) * 1.6 + softly) / DESIGN_HEIGHT
        const padX = Math.max(8, Math.ceil(reach * (1 + most) - w / 2 + 2))
        const padTop = Math.max(10, Math.ceil(hy * (1 + most) - h / 2 + 2))
        const padBottom = Math.round(h * Math.max(0.8, below + 0.08) + 4)
        const origin = `${padX + w / 2}px ${padTop + h / 2}px`
        const undo = px === 1 && py === 1 ? '' : `${(1 / px).toFixed(6)} ${(1 / py).toFixed(6)}`
        if (undo !== unstretched || (undo && origin !== unstretchedAt)) {
          canvas.style.transformOrigin = unstretchedAt = origin
          canvas.style.scale = unstretched = undo
        }
        const rect = host.getBoundingClientRect()
        const pc = clamp(press.x)
        const unit = h / DESIGN_HEIGHT
        const bevel = lerp(DESIGN_HEIGHT * 0.42, 62, pc)
        const radius = corner === null ? 999 : corner * (hy / (h / 2))
        const bridge = h * 0.34 * py * smooth(0, 0.15, t) * (1 - smooth(0.8, 1, t))
        const dip = Math.hypot(hy * py, (pullShift * k * px) / 2) - hy * py

        return {
          left: -padX - host.clientLeft,
          top: -padTop - host.clientTop,
          width: w + 2 * padX,
          height: h + padTop + padBottom,
          unit,
          cx: padX + w / 2,
          cy: padTop + h / 2,
          hx: ((w / 2 - pullShift / 2) * k + grow * growX.x) * px,
          hy: hy * py,
          radius,
          bodyX: (-pullShift / 2) * k * px,
          droplet: t > 0.001 ? { x: dropX * px, r: hy * py, k: lerp(bridge, Math.min(bridge, 4 * dip), closing) } : undefined,
          bevel: corner === null ? bevel : Math.min(bevel, (radius / unit) * 1.2),
          band: corner === null || hasDroplet ? undefined : bevel * 0.35,
          shadow: 0.12 * lerp(0.55, 1, pc),
          shadowSoftness: 34 * lerp(0.6, 1, pc) * Math.max(0.05, o?.shadowSoftness ?? 1),
          shadowOffset: 22 * lerp(0.5, 1, pc) * Math.max(0, o?.shadowOffset ?? 1),
          strength: 1,
          color: mixRgb(color[0], color[1], colorT),
          border: border ? mixRgb(border[0], border[1], colorT) : undefined,
          surface,
          edgeClear: 0.2,
          cursorLight: true,
          pointerLight: true,
          screenX: rect.left + rect.width / 2,
          screenY: rect.top + rect.height / 2,
        }
      },
      drawn: () => {
        if (ready) return
        ready = true
        host.dataset.glassReady = ''
      },
      lost: () => {
        delete host.dataset.glassReady
        view.grow = 1
      },
    }

    const isDisabled = () => host.matches(":disabled, [aria-disabled='true']")
    const dirty = () => { view.dirty = true; engine.wake() }
    pokeRef.current = dirty
    nodRef.current = () => {
      if (!swell || host.matches(':disabled')) return
      if (hasDroplet && dropletRef.current === 'merged' && drop.x >= NOD_AT) nodDue = true
      else playNod()
      dirty()
    }
    pulseRef.current = () => {
      if (!swell || host.matches(':disabled')) return
      if (hovered) { growX.v += PULSE_KICK.x; growY.v += PULSE_KICK.y }
      settle = Math.max(0, pulseHoldRef.current ?? PULSE)
      engine.light(view)
      dirty()
    }

    const onDown = () => { if (swell && !isDisabled()) { pressed = true; engine.wake() } }
    const onUp = () => { pressed = false; engine.wake() }
    const onEnter = (e: PointerEvent) => { if (swell && e.pointerType === 'mouse' && !isDisabled()) { hovered = true; dirty() } }
    const onLeave = () => { pressed = false; hovered = false; dirty() }

    host.addEventListener('pointerdown', onDown)
    host.addEventListener('pointerup', onUp)
    host.addEventListener('pointercancel', onUp)
    host.addEventListener('pointerenter', onEnter)
    host.addEventListener('pointerleave', onLeave)
    const io = new IntersectionObserver(([entry]) => { view.visible = entry.isIntersecting; dirty() })
    io.observe(host)
    const ro = new ResizeObserver(dirty)
    ro.observe(host)
    const mo = new MutationObserver(dirty)
    mo.observe(host, { childList: true, attributes: true, attributeFilter: ['class', 'disabled', 'aria-pressed', 'aria-checked', 'aria-selected', 'aria-expanded', 'data-state'] })
    engine.add(view)

    return () => {
      engine.remove(view)
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      io.disconnect(); ro.disconnect(); mo.disconnect()
      host.removeEventListener('pointerdown', onDown)
      host.removeEventListener('pointerup', onUp)
      host.removeEventListener('pointercancel', onUp)
      host.removeEventListener('pointerenter', onEnter)
      host.removeEventListener('pointerleave', onLeave)
      delete host.dataset.glassReady
      host.style.removeProperty('--glass-bend')
      canvas.style.scale = ''
      pokeRef.current = pulseRef.current = nodRef.current = null
    }
  }, [disabled, swell, pull])

  return (
    <>
      <GlassStyles />
      <canvas ref={canvasRef} aria-hidden style={{ position: 'absolute', zIndex: -1, maxWidth: 'none', pointerEvents: 'none', width: 0, height: 0 }} />
    </>
  )
}

export default GlassLayer
