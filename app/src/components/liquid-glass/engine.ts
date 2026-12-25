export type Rgb = [number, number, number]
export type Rgba = [number, number, number, number]

export type GlassLens = {
  left: number
  top: number
  width: number
  height: number
  unit: number
  cx: number
  cy: number
  hx: number
  hy: number
  radius: number
  bodyX: number
  droplet?: { x: number; r: number; k: number }
  bevel: number
  band?: number
  shadow: number
  shadowSoftness: number
  shadowOffset: number
  strength: number
  color: Rgb
  surface: Rgb
  edgeClear: number
  border?: Rgb
  refraction?: {
    paint: (back: CanvasRenderingContext2D, front: CanvasRenderingContext2D) => void | boolean
    refract: number
    magnify: number
    dispersion: number
    blurCenter: number
    blurEdge: number
    frost: number
  }
  cursorLight: boolean
  glow?: { x: number; y: number; r: number; amount: number }
  pointerLight?: boolean
  screenX: number
  screenY: number
}

export type GlassView = {
  canvas: HTMLCanvasElement
  ctx: CanvasRenderingContext2D
  dirty: boolean
  visible: boolean
  step: (dt: number, reducedMotion: boolean) => boolean
  lens: (refresh: boolean) => GlassLens | null
  drawn?: () => void
  lost: () => void
  pull?: boolean
  held?: boolean
  grow?: number
  button?: boolean
  pulled?: { x: number; y: number; sx: number; sy: number }
}

export type GlassEngine = {
  add: (view: GlassView) => void
  remove: (view: GlassView) => void
  wake: () => void
  light: (view: GlassView, how?: { brief?: boolean }) => void
  lit: (view: GlassView) => boolean
  resolveColor: (css: string) => Rgba
}

export type Spring = { x: number; v: number }

export function stepSpring(s: Spring, target: number, { omega, zeta }: { omega: number; zeta: number }, dt: number) {
  const d = s.x - target
  if (zeta > 0.9995) {
    const b = s.v + omega * d
    const e = Math.exp(-omega * dt)
    s.x = target + (d + b * dt) * e
    s.v = (s.v - omega * b * dt) * e
  } else {
    const wd = omega * Math.sqrt(1 - zeta * zeta)
    const b = (s.v + zeta * omega * d) / wd
    const e = Math.exp(-zeta * omega * dt)
    const cos = Math.cos(wd * dt)
    const sin = Math.sin(wd * dt)
    const x = (d * cos + b * sin) * e
    s.x = target + x
    s.v = e * wd * (b * cos - d * sin) - zeta * omega * x
  }
  const scale = Math.max(1, Math.abs(target))
  const settled = Math.abs(s.x - target) < 5e-4 * scale && Math.abs(s.v) < 0.005 * scale
  if (settled) {
    s.x = target
    s.v = 0
  }
  return !settled
}

export const GLOW = { amount: 3.55, stack: 3, reach: 1.65, spread: 3, hold: 0.2, riseSpeed: 60, fadeSpeed: 5.5, spreadSpeed: 5 }
export const GLOW_SMALL: typeof GLOW = { ...GLOW, reach: 0.7, spread: 0.7, riseSpeed: 24 }
export const GLOW_BRIEF = { hold: 0.05, riseSpeed: 90, fadeSpeed: 11, spreadSpeed: 10 }
export const LIGHT = { on: true, strength: 0.3, strengthDark: 0.16, press: 1, size: 0.9, sizeMin: 36, sizeMax: 180, rise: 0.24, riseBounce: 0.2, fade: 0.42 }

export const SPRINGS = {
  press: { omega: 16, zeta: 0.6 },
  hoverX: { omega: 17, zeta: 0.42 },
  hoverY: { omega: 12, zeta: 0.34 },
  dropletOut: { omega: 5, zeta: 0.72 },
  dropletIn: { omega: 13, zeta: 0.7 },
  slide: { omega: 14, zeta: 0.75 },
  drag: { omega: 40, zeta: 0.999 },
} as const

export const PULL = {
  on: true,
  smallUntil: 72,
  smallReach: 4,
  smallReachPerPx: 0.15,
  reach: 3,
  reachPerPx: 0.04,
  reachMax: 10,
  resistance: 0.55,
  follow: 0.18,
  followPerPx: 5e-4,
  release: 0.5,
  releaseBounce: 0.42,
  stretch: 0.5,
  stretchPerSpeed: 7e-5,
  stretchPerDrift: 5e-5,
  smallStretchMax: 0.2,
  stretchMax: 0.12,
  driftIn: 12,
  driftOut: 10,
}

export type GlassTempo = 'default' | 'quick'
export const TEMPO_CSS = `[data-glass-tempo=quick]{--glass-swap-time:.25s;--glass-swap-ease:cubic-bezier(0.23,1,0.32,1);--glass-letter-time:.25s;--glass-letter-ease:cubic-bezier(0.23,1,0.32,1)}
[data-glass-tempo=default]{--glass-swap-time:.38s;--glass-swap-ease:cubic-bezier(.2,.8,.2,1);--glass-letter-time:.4s;--glass-letter-ease:ease-out}`

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v))
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}
export const mixRgb = (a: Rgb, b: Rgb, t: number): Rgb => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]

const isVisibleColor = (c: string) => !!c && c !== 'transparent' && !/rgba\(.*,\s*0\)$/.test(c) && !/\/\s*0\)$/.test(c)

export function surfaceColorOf(el: Element | null): string {
  for (let a = el; a; a = a.parentElement) {
    const c = getComputedStyle(a).backgroundColor
    if (isVisibleColor(c)) return c
  }
  return getComputedStyle(document.documentElement).colorScheme.includes('dark') ? 'black' : 'white'
}

export const DESIGN_HEIGHT = 120

const VERTEX = `#version 300 es
in vec2 a;
void main() { gl_Position = vec4(a, 0.0, 1.0); }
`

const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 uSize, uCenter, uHalf, uLightDir;
uniform float uUnit, uDevicePx, uRadius, uBevel, uBodyX, uBand, uFieldRadius;
uniform vec3 uDrop;
uniform float uShadow, uShadowSoft, uShadowOffset, uLightMix, uEdgeClear;
uniform vec3 uSurface, uColor, uBorder;
uniform float uBorderWidth;
uniform sampler2D uBack, uFront;
uniform float uTextured, uRefract, uMag, uDisp, uBlurCenter, uBlurEdge, uBlurShift, uFrost;
uniform vec4 uGlow, uLight;
out vec4 outColor;

vec2 toUv(vec2 d) {
  vec2 q = d * uUnit;
  return clamp(vec2(q.x / uSize.x, 1.0 - q.y / uSize.y), vec2(0.0005), vec2(0.9995));
}
vec3 backdrop(vec2 st, float lod) {
  vec4 c = textureLod(uBack, st, max(lod, 0.0));
  return c.rgb + (1.0 - c.a) * uSurface;
}
vec3 bent(vec2 p, vec2 bend, float split, float lod) {
  return vec3(
    backdrop(toUv(p + bend * (1.0 + split)), lod).r,
    backdrop(toUv(p + bend), lod).g,
    backdrop(toUv(p + bend * (1.0 - split)), lod).b);
}
float roundRect(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
float shape(vec2 p) {
  float body = roundRect(p - vec2(uBodyX, 0.0), uHalf, uRadius);
  if (uDrop.y > 0.0) {
    float d = length(p - vec2(uDrop.x, 0.0)) - uDrop.y;
    float k = max(uDrop.z, 1e-3);
    float h = clamp(0.5 + 0.5 * (d - body) / k, 0.0, 1.0);
    body = mix(d, body, h) - k * h * (1.0 - h);
  }
  return body;
}
float dim(float k) { return pow(clamp(k, 0.0, 1.0), 1.0 / 2.2); }
vec3 dim(vec3 k) { return pow(clamp(k, 0.0, 1.0), vec3(1.0 / 2.2)); }
float height(vec2 p, float bevel) {
  float t = pow(clamp(-shape(p) / bevel, 0.0, 1.0), 1.0 / 1.4);
  return sqrt(1.0 - (1.0 - t) * (1.0 - t));
}

void main() {
  vec2 px = vec2(gl_FragCoord.x, uSize.y - gl_FragCoord.y);
  vec2 local = px / uUnit - uCenter;
  float dist = shape(local);

  float ny = local.y / uHalf.y;
  float nx = (local.x - uBodyX) / uHalf.x;
  float vFade = smoothstep(-0.1, 0.9, ny) * 0.92 + 0.08;
  float outside = smoothstep(-4.0, 14.0, dist);
  float near = 1.0 - smoothstep(-6.0, uShadowSoft, shape(local - vec2(0.0, uShadowOffset)));
  float far = 1.0 - smoothstep(-10.0, uShadowSoft * 1.5, shape(local - vec2(0.0, uShadowOffset * 1.6)));
  float border = min(min(px.x, px.y), min(uSize.x - px.x, uSize.y - px.y));
  float sh = clamp((near + far) * uShadow * vFade * outside, 0.0, 0.85) * smoothstep(0.0, 14.0, border);
  vec4 outsideCol = vec4(0.0, 0.0, 0.0, 1.0 - dim(1.0 - sh));

  float aa = max(fwidth(dist), 1e-4);
  float mask = 1.0 - smoothstep(-aa, aa, dist);
  if (mask <= 0.0) {
    outColor = outsideCol;
    return;
  }

  float e = 1.25;
  float h = height(local, uBevel);
  vec2 grad = vec2(height(local + vec2(e, 0.0), uBevel) - h, height(local + vec2(0.0, e), uBevel) - h) / e;
  vec3 normal = normalize(vec3(-grad * 42.0, 1.0));
  float depth = clamp(1.0 - h, 0.0, 1.0);
  float edge = 1.0 - smoothstep(0.0, uBevel * 0.35, -dist);
  vec2 dir = normalize(vec2(shape(local + vec2(e, 0.0)) - dist, shape(local + vec2(0.0, e)) - dist) + 1e-6);

  vec3 glass;
  if (uTextured > 0.5) {
    float bendEdge = edge;
    vec2 bendDir = dir;
    if (uBand > 0.0) {
      float fd = roundRect(local - vec2(uBodyX, 0.0), uHalf, uFieldRadius);
      bendDir = normalize(vec2(roundRect(local + vec2(e - uBodyX, 0.0), uHalf, uFieldRadius) - fd, roundRect(local + vec2(-uBodyX, e), uHalf, uFieldRadius) - fd) + 1e-6);
      bendEdge = 1.0 - smoothstep(0.0, uBand, -fd);
    }
    vec2 magnified = local / (uMag * h + 1.0);
    vec2 bend = -bendDir * uRefract * pow(bendEdge, 1.6);
    float lod = max(mix(uBlurCenter, uBlurEdge, pow(bendEdge, 1.3)) + uBlurShift, 0.0);
    glass = bent(uCenter + magnified, bend, uDisp * 0.35, lod);
  } else {
    glass = mix(uSurface, uColor, 1.0 - edge * uEdgeClear);
  }

  float top = (1.0 - smoothstep(-0.05, 0.75, ny)) * (1.0 - nx * 0.12) * 0.18 + 0.02;
  glass *= dim(1.0 - vec3(1.0, 1.0, 0.72) * top);
  glass = mix(glass, uColor, uFrost * step(0.5, uTextured));

  float up = clamp(-dir.y, 0.0, 1.0);
  float right = clamp(dir.x, 0.0, 1.0);
  float left = clamp(-dir.x, 0.0, 1.0);
  float down = clamp(dir.y, 0.0, 1.0);
  float innerBand = smoothstep(uBevel * -0.19, uBevel * -0.024, dist);
  glass *= dim(1.0 - innerBand * (up + left * 0.6 + right * 0.3 + down * 0.15) * 0.22);
  float deepBand = smoothstep(uBevel * -0.73, uBevel * -0.13, dist);
  glass *= dim(1.0 - deepBand * left * 0.2);
  float hx = (dist + uBevel * 0.45) / (uBevel * 0.26);
  glass *= dim(1.0 - exp(-hx * hx) * (right * 0.9 + up * 0.5 + left * 0.4 + down * 0.3) * 0.15);

  float fresnel = pow(clamp(1.0 - normal.z, 0.0, 1.0), 6.0);
  float rimW = max(uDevicePx * 1.1, 1.0);
  float rimLine = 1.0 - smoothstep(0.0, rimW * 1.6, abs(dist + rimW * 1.8));
  float fall = exp(-(local.y / 30.0) * (local.y / 30.0));
  float studio = right * right * fall * 0.9 + down * down * 0.2 + left * left * 0.55;
  float lightCos = dot(dir, uLightDir);
  float facing = clamp(lightCos, 0.0, 1.0);
  float away = clamp(-lightCos, 0.0, 1.0);
  float lean = uLightMix * 0.4;
  glass += vec3(1.0) * (rimLine * mix(studio, facing * facing * 0.9 + away * away * 0.55, lean) * 0.55 + fresnel * mix(right, facing, lean) * 0.02);

  if (uGlow.w > 0.0) {
    vec2 gd = (local - uGlow.xy) / max(uGlow.z, 1.0);
    float glowAt = uGlow.w * exp(-dot(gd, gd));
    float glassL = max(dot(glass, vec3(0.2126, 0.7152, 0.0722)), 1e-4);
    glass *= pow(glassL, 1.0 / (1.0 + glowAt)) / glassL;
  }

  float white = uLight.w > 0.0 ? uLight.w * max(1.0 - length(local - uLight.xy) / max(uLight.z, 1e-3), 0.0) : 0.0;
  if (white > 0.0) glass = mix(glass, vec3(1.0), min(white, 1.0));

  glass += vec3(1.0, 0.92, 0.86) * smoothstep(0.72, 0.98, depth) * down * 0.08;
  glass = mix(glass, uBorder, smoothstep(-uBorderWidth - aa, -uBorderWidth + aa, dist) * step(1e-4, uBorderWidth));

  vec4 col = mix(outsideCol, vec4(clamp(glass, 0.0, 1.0), 1.0), mask);
  vec4 fg = texture(uFront, gl_FragCoord.xy / uSize) * mask * uFrost * step(0.5, uTextured);
  outColor = fg + col * (1.0 - fg.a);
}
`

function rubberBand(offset: number, limit: number, resistance = 0.55) {
  if (!(limit > 0)) return 0
  return Math.sign(offset) * limit * (1 - 1 / ((Math.abs(offset) * resistance) / limit + 1))
}

function createEngine(): GlassEngine | null {
  const glCanvas = document.createElement('canvas')
  const gl = glCanvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false })
  if (!gl) return null
  const compile = (type: number, src: string) => {
    const s = gl.createShader(type)
    if (!s) return null
    gl.shaderSource(s, src)
    gl.compileShader(s)
    return s
  }
  const vs = compile(gl.VERTEX_SHADER, VERTEX)
  const fs = compile(gl.FRAGMENT_SHADER, FRAGMENT)
  const program = gl.createProgram()
  if (!vs || !fs || !program) return null
  gl.attachShader(program, vs)
  gl.attachShader(program, fs)
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    for (const s of [vs, fs]) if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.warn('[liquid-glass] shader failed to compile', gl.getShaderInfoLog(s))
    return null
  }
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const attr = gl.getAttribLocation(program, 'a')
  gl.enableVertexAttribArray(attr)
  gl.vertexAttribPointer(attr, 2, gl.FLOAT, false, 0, 0)

  const layer = () => {
    const canvas = document.createElement('canvas')
    return { canvas, ctx: canvas.getContext('2d') }
  }
  const filters = (mipmapped: boolean) => {
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mipmapped ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR)
  }
  const texture = (mipmapped: boolean) => {
    const tex = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
    filters(mipmapped)
    if (mipmapped) gl.generateMipmap(gl.TEXTURE_2D)
    return tex
  }
  type Picture = { tex: WebGLTexture | null; w: number; h: number }
  const upload = (to: Picture, from: HTMLCanvasElement, mipmapped: boolean) => {
    const w = from.width
    const h = from.height
    if (!to.tex || to.w !== w || to.h !== h) {
      if (to.tex) gl.deleteTexture(to.tex)
      to.tex = gl.createTexture()
      gl.bindTexture(gl.TEXTURE_2D, to.tex)
      filters(mipmapped)
      gl.texStorage2D(gl.TEXTURE_2D, mipmapped ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, gl.RGBA8, w, h)
      to.w = w
      to.h = h
    } else gl.bindTexture(gl.TEXTURE_2D, to.tex)
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, from)
    if (mipmapped) gl.generateMipmap(gl.TEXTURE_2D)
  }

  const back = layer()
  const front = layer()
  if (!back.ctx || !front.ctx) return null
  type Layer = ReturnType<typeof layer>
  type Layers = { back: Layer; front: Layer | null; used: number }
  const layersOf = new Map<string, Layers>()
  let layerUse = 0
  const sized = (w: number, h: number) => {
    const l = layer()
    l.canvas.width = w
    l.canvas.height = h
    return l
  }
  const layersFor = (w: number, h: number, fw: number, fh: number) => {
    const key = `${w}x${h}|${fw}x${fh}`
    let l = layersOf.get(key)
    if (!l) {
      if (layersOf.size >= 8) {
        let oldest = ''
        let least = Infinity
        for (const [k, o] of layersOf) if (o.used < least) [oldest, least] = [k, o.used]
        const gone = layersOf.get(oldest)
        for (const o of gone ? [gone.back, gone.front] : []) if (o) o.canvas.width = o.canvas.height = 0
        layersOf.delete(oldest)
      }
      layersOf.set(key, (l = { back: sized(w, h), front: null, used: 0 }))
    }
    if (fw && !l.front) l.front = sized(fw, fh)
    l.used = ++layerUse
    return l
  }

  type Painted = { back: Picture; front: Picture; w: number; h: number; at: number }
  const painted = new Map<GlassView, Painted>()
  const blank = { back: texture(true), front: texture(false) }
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
  gl.uniform1i(gl.getUniformLocation(program, 'uBack'), 0)
  gl.uniform1i(gl.getUniformLocation(program, 'uFront'), 1)

  const locations = new Map<string, WebGLUniformLocation | null>()
  const u = (name: string) => {
    let loc = locations.get(name)
    if (loc === undefined) locations.set(name, (loc = gl.getUniformLocation(program, name)))
    return loc
  }

  const sent: number[] = []
  const names: string[] = []
  const sizes: number[] = []
  let uniformCount = 0
  const set = (name: string, a: number, b?: number, c?: number, d?: number) => {
    const idx = uniformCount++
    names[idx] = name
    sizes[idx] = b === undefined ? 1 : c === undefined ? 2 : d === undefined ? 3 : 4
    const base = idx * 4
    sent[base] = a
    sent[base + 1] = b ?? 0
    sent[base + 2] = c ?? 0
    sent[base + 3] = d ?? 0
  }
  const held = new Map<string, [number, number, number, number]>()
  const send = () => {
    for (let i = 0; i < uniformCount; i++) {
      const at = i * 4
      const a = sent[at], b = sent[at + 1], c = sent[at + 2], d = sent[at + 3]
      let h = held.get(names[i])
      if (h && h[0] === a && h[1] === b && h[2] === c && h[3] === d) continue
      if (!h) held.set(names[i], [a, b, c, d])
      else { h[0] = a; h[1] = b; h[2] = c; h[3] = d }
      const to = u(names[i])
      if (sizes[i] === 1) gl.uniform1f(to, a)
      else if (sizes[i] === 2) gl.uniform2f(to, a, b)
      else if (sizes[i] === 3) gl.uniform3f(to, a, b, c)
      else gl.uniform4f(to, a, b, c, d)
    }
  }
  const shown = new WeakMap<GlassView, { sent: number[]; len: number; box: string }>()
  const views = new Set<GlassView>()
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  let dead = false

  const probeCanvas = document.createElement('canvas')
  probeCanvas.width = probeCanvas.height = 1
  const probe = probeCanvas.getContext('2d', { willReadFrequently: true })
  const ABSOLUTE = /^(?:#[0-9a-f]{3,8}|(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\([^()]*\)|black|white|transparent)$/i
  const resolved = new Map<string, Rgba>()
  const resolveColor = (css: string): Rgba => {
    if (!probe) return [1, 1, 1, 1]
    const fixed = ABSOLUTE.test(css) && !/currentcolor/i.test(css)
    const known = fixed ? resolved.get(css) : undefined
    if (known) return [known[0], known[1], known[2], known[3]]
    const span = document.createElement('span')
    span.style.color = css
    document.body.appendChild(span)
    const computed = getComputedStyle(span).color
    span.remove()
    probe.clearRect(0, 0, 1, 1)
    probe.fillStyle = computed
    probe.fillRect(0, 0, 1, 1)
    const [r, g, b, a] = probe.getImageData(0, 0, 1, 1).data
    if (fixed) {
      if (resolved.size > 400) resolved.clear()
      resolved.set(css, [r / 255, g / 255, b / 255, a / 255])
    }
    return [r / 255, g / 255, b / 255, a / 255]
  }

  const pointer = { x: 0, y: 0, active: false, moved: false, mix: 0 }
  const beam = { x: 0, y: 0, over: null as EventTarget | null, id: -1 }
  type Lit = { glow: Spring; x: number; y: number; press: boolean; key: boolean; free: boolean; sx: number; sy: number; hx: number; hy: number; bodyX: number }
  const lights = new Map<GlassView, Lit>()
  let relit = false
  const hostOf = (v: GlassView) => v.canvas.parentElement
  const under = (v: GlassView, s: Lit) => {
    if (Math.abs(beam.x - s.sx) > s.hx || Math.abs(beam.y - s.sy) > s.hy) return false
    if (s.free) return true
    const host = hostOf(v)
    return !!host && beam.over instanceof Node && host.contains(beam.over) && !host.matches(':disabled, [data-disabled], [aria-disabled="true"]')
  }
  const innermost = (v: GlassView) => {
    const host = hostOf(v)
    for (const [other, s] of lights) {
      const inner = hostOf(other)
      if (other !== v && !s.free && other.visible && host && inner && inner !== host && host.contains(inner) && under(other, s)) return false
    }
    return true
  }
  const stepLight = (v: GlassView, dt: number, still: boolean) => {
    const s = lights.get(v)
    if (!s) return false
    const heldNow = s.press || s.key
    const target = LIGHT.on && heldNow ? LIGHT.press : 0
    if (still) {
      const changed = s.glow.x !== target
      s.glow.x = target
      s.glow.v = 0
      return changed
    }
    return stepSpring(s.glow, target, heldNow ? { omega: (2 * Math.PI) / Math.max(LIGHT.rise, 0.01), zeta: clamp(1 - LIGHT.riseBounce, 0.05, 1) } : { omega: (2 * Math.PI) / Math.max(LIGHT.fade, 0.01), zeta: 1 }, dt)
  }

  type Flash = { glow: Spring; spread: Spring; x: number; y: number; hold: number; level: number; small: number; height: number; by: number; key: boolean; brief: boolean }
  const flashes = new Map<GlassView, Flash>()
  const flashTune = (small: number, brief = false): typeof GLOW => {
    if (brief) return { ...flashTune(small), ...GLOW_BRIEF }
    if (small <= 0) return GLOW
    if (small >= 1) return GLOW_SMALL
    const mixed = { ...GLOW }
    for (const name of Object.keys(mixed) as (keyof typeof GLOW)[]) mixed[name] = lerp(GLOW[name], GLOW_SMALL[name], small)
    return mixed
  }
  const flash = (v: GlassView, x?: number, y?: number, brief = false) => {
    const host = hostOf(v)
    if (!host) return null
    let f = flashes.get(v)
    if (!f) flashes.set(v, (f = { glow: { x: 0, v: 0 }, spread: { x: 0, v: 0 }, x: 0, y: 0, hold: 0, level: 0, small: 0, height: 0, by: -1, key: false, brief: false }))
    const r = host.getBoundingClientRect()
    if (f.glow.x < 0.08) f.spread.x = f.spread.v = 0
    f.x = x === undefined ? 0 : clamp(x - (r.left + r.width / 2), -r.width / 2, r.width / 2)
    f.y = y === undefined ? 0 : clamp(y - (r.top + r.height / 2), -r.height / 2, r.height / 2)
    f.brief = brief
    f.height = host.offsetHeight
    f.small = 1 - smooth(2, 2.4, host.offsetWidth / Math.max(f.height, 1))
    const tune = flashTune(f.small, f.brief)
    f.level = Math.min(Math.max(f.glow.x, 0) + 1, tune.stack)
    f.hold = tune.hold
    wake()
    return f
  }
  const stepFlash = (v: GlassView, dt: number, still: boolean) => {
    const f = flashes.get(v)
    if (!f) return false
    if (still) {
      const changed = f.glow.x !== 0
      f.glow.x = f.glow.v = f.spread.x = f.spread.v = f.hold = 0
      return changed
    }
    const lit = f.by !== -1 || f.key || f.hold > 0
    const holding = f.hold > 0
    f.hold = Math.max(0, f.hold - dt)
    const tune = flashTune(f.small, f.brief)
    const a = stepSpring(f.glow, lit ? f.level : 0, { omega: lit ? tune.riseSpeed : tune.fadeSpeed, zeta: 1 }, dt)
    const b = stepSpring(f.spread, lit || f.glow.x > 0.004 ? 1 : 0, { omega: tune.spreadSpeed, zeta: 1 }, dt)
    return holding || a || (b && f.glow.x > 0.004)
  }

  type Pulled = {
    x: Spring
    y: Spring
    by: { id: number; x: number; y: number; nowX: number; nowY: number; cx: number; cy: number; lastX: number; lastY: number; size: number } | null
    driftX: number
    driftY: number
    own: string[] | null
    moved: string
    scaled: string
  }
  const pulls = new Map<GlassView, Pulled>()
  const pulledOf = (v: GlassView) => {
    let p = pulls.get(v)
    if (!p) pulls.set(v, (p = { x: { x: 0, v: 0 }, y: { x: 0, v: 0 }, by: null, driftX: 0, driftY: 0, own: null, moved: '', scaled: '' }))
    return p
  }
  const restOf = (host: HTMLElement, p: Pulled) => {
    const r = host.getBoundingClientRect()
    return { x: r.left + r.width / 2 - p.x.x, y: r.top + r.height / 2 - p.y.x }
  }
  const stepPull = (v: GlassView, dt: number, still: boolean) => {
    const p = pulls.get(v)
    if (!p && v.grow === undefined) return false
    const host = hostOf(v)
    if (!host) return false
    const s = p ?? pulledOf(v)
    if (s.by && (v.pull !== true || !PULL.on)) {
      s.by = null
      v.held = false
    }
    let sx = 1, sy = 1, moving = false
    if (still) {
      s.x.x = s.x.v = s.y.x = s.y.v = s.driftX = s.driftY = 0
    } else if (s.by || s.x.x !== 0 || s.y.x !== 0 || s.x.v !== 0 || s.y.v !== 0 || s.driftX !== 0 || s.driftY !== 0) {
      const w = Math.max(host.offsetWidth, 1)
      const h = Math.max(host.offsetHeight, 1)
      const size = Math.max(w, h)
      const small = size <= PULL.smallUntil
      let tx = 0, ty = 0
      const by = s.by
      if (by) {
        const at = restOf(host, s)
        const dx = small ? by.nowX - by.x - (at.x - by.cx) : by.nowX - clamp(by.nowX, at.x - w / 2, at.x + w / 2)
        const dy = small ? by.nowY - by.y - (at.y - by.cy) : by.nowY - clamp(by.nowY, at.y - h / 2, at.y + h / 2)
        const limit = small ? PULL.smallReach + PULL.smallReachPerPx * size : Math.min(PULL.reachMax, PULL.reach + PULL.reachPerPx * size)
        tx = rubberBand(dx, limit, PULL.resistance)
        ty = rubberBand(dy, limit, PULL.resistance)
        if (dt > 0) {
          s.driftX += ((at.x - by.lastX) / dt - s.driftX) * Math.min(1, dt * PULL.driftIn)
          s.driftY += ((at.y - by.lastY) / dt - s.driftY) * Math.min(1, dt * PULL.driftIn)
        }
        by.lastX = at.x
        by.lastY = at.y
      } else {
        s.driftX = Math.abs(s.driftX) < 1 ? 0 : s.driftX * Math.exp(-dt * PULL.driftOut)
        s.driftY = Math.abs(s.driftY) < 1 ? 0 : s.driftY * Math.exp(-dt * PULL.driftOut)
      }
      const spring = by ? { omega: (2 * Math.PI) / (PULL.follow + PULL.followPerPx * by.size), zeta: 1 } : { omega: (2 * Math.PI) / PULL.release, zeta: 1 - PULL.releaseBounce }
      const mx = stepSpring(s.x, tx, spring, dt)
      const my = stepSpring(s.y, ty, spring, dt)
      const most = small ? PULL.smallStretchMax : PULL.stretchMax
      const along = (pull: Spring, length: number, drift: number) =>
        Math.min(most, (PULL.stretch * Math.abs(pull.x)) / length + PULL.stretchPerSpeed * Math.abs(pull.v) + PULL.stretchPerDrift * Math.abs(drift))
      const kx = along(s.x, w, s.driftX)
      const ky = along(s.y, h, s.driftY)
      sx = (1 + kx) / Math.sqrt(1 + ky)
      sy = (1 + ky) / Math.sqrt(1 + kx)
      moving = !!by || mx || my || s.driftX !== 0 || s.driftY !== 0
    }
    const on = Math.abs(s.x.x) > 0.01 || Math.abs(s.y.x) > 0.01
    const moved = !on ? '' : s.own ? `calc(${s.own[0]} + ${s.x.x.toFixed(3)}px) calc(${s.own[1] ?? '0px'} + ${s.y.x.toFixed(3)}px)` : `${s.x.x.toFixed(3)}px ${s.y.x.toFixed(3)}px`
    const grow = v.grow ?? 1
    const even = Math.abs(sx - 1) < 1e-4 && Math.abs(sy - 1) < 1e-4
    const scaled = even ? (grow === 1 ? '' : grow.toFixed(4)) : `${(grow * sx).toFixed(5)} ${(grow * sy).toFixed(5)}`
    if (moved !== s.moved || scaled !== s.scaled) moving = true
    if (moved !== s.moved) host.style.translate = s.moved = moved
    if (scaled !== s.scaled) host.style.scale = s.scaled = scaled
    const at = v.pulled ?? (v.pulled = { x: 0, y: 0, sx: 1, sy: 1 })
    at.x = on ? s.x.x : 0
    at.y = on ? s.y.x : 0
    at.sx = even ? 1 : sx
    at.sy = even ? 1 : sy
    return moving
  }

  const shownBox = { x: 0, y: 0, w: 0, h: 0 }
  const shownOf = (m: GlassLens, dpr: number, devW: number, devH: number) => {
    if (m.droplet && m.droplet.r > 0) return null
    const unit = m.unit
    const hx = Math.max(m.hx / unit, 0.5)
    const hy = Math.max(m.hy / unit, 0.5)
    let side = hx, up = hy, down = hy
    if (m.shadow * m.strength > 0) {
      const soft = m.shadowSoftness
      const off = m.shadowOffset
      if (!(soft > 0) || !Number.isFinite(off)) return null
      side = hx + 1.5 * soft
      up = hy + Math.max(0, soft - off, 1.5 * soft - 1.6 * off)
      down = hy + Math.max(0, soft + off, 1.5 * soft + 1.6 * off)
    }
    const k = unit * dpr
    const cx = (m.cx + m.bodyX) / unit
    const cy = m.cy / unit
    const x0 = Math.max(0, Math.floor((cx - side) * k) - 3)
    const x1 = Math.min(devW, Math.ceil((cx + side) * k) + 3)
    const y0 = Math.max(0, Math.floor((cy - up) * k) - 3)
    const y1 = Math.min(devH, Math.ceil((cy + down) * k) + 3)
    if (!(x1 > x0 && y1 > y0) || (x1 - x0) * (y1 - y0) >= 0.85 * devW * devH) return null
    shownBox.x = x0; shownBox.y = y0; shownBox.w = x1 - x0; shownBox.h = y1 - y0
    return shownBox
  }

  const draw = (v: GlassView, refresh: boolean, repaint: boolean) => {
    const m = v.lens(refresh)
    let on = shown.get(v)
    if (!on) shown.set(v, (on = { sent: [], len: 0, box: '' }))
    if (!m || m.width < 2 || m.height < 2) {
      v.ctx.clearRect(0, 0, v.canvas.width, v.canvas.height)
      on.len = 0
      return
    }
    const box = `${m.left}|${m.top}|${m.width}|${m.height}`
    if (box !== on.box) {
      on.box = box
      const st = v.canvas.style
      st.left = `${m.left}px`
      st.top = `${m.top}px`
      st.width = `${m.width}px`
      st.height = `${m.height}px`
    }
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const devW = Math.max(2, Math.round(m.width * dpr))
    const devH = Math.max(2, Math.round(m.height * dpr))
    if (v.canvas.width !== devW || v.canvas.height !== devH) {
      v.canvas.width = devW
      v.canvas.height = devH
      on.len = 0
    }

    const unit = m.unit
    const r = m.refraction
    let fresh = true
    let p: Painted | undefined
    let layers: Layers | undefined
    const fronted = !!r && r.paint.length > 1
    if (r) {
      p = painted.get(v)
      if (!p) painted.set(v, (p = { back: { tex: null, w: 0, h: 0 }, front: { tex: null, w: 0, h: 0 }, w: 0, h: 0, at: 0 }))
      const now = performance.now()
      const sized = p.w === devW && p.h === devH
      fresh = !repaint && sized && now - p.at < 120
      if (!fresh) {
        const l = layersFor(devW, devH, fronted ? devW : 0, fronted ? devH : 0)
        l.back.ctx!.setTransform(1, 0, 0, 1, 0, 0)
        l.back.ctx!.clearRect(0, 0, devW, devH)
        l.back.ctx!.setTransform(dpr, 0, 0, dpr, 0, 0)
        if (fronted && l.front) {
          l.front.ctx!.setTransform(1, 0, 0, 1, 0, 0)
          l.front.ctx!.clearRect(0, 0, devW, devH)
          l.front.ctx!.setTransform(dpr, 0, 0, dpr, 0, 0)
        }
        fresh = r.paint(l.back.ctx!, (l.front ?? front).ctx!) === false && sized
        if (!fresh) {
          layers = l; p.w = devW; p.h = devH; p.at = now
        }
      }
    }

    uniformCount = 0
    set('uTextured', r ? 1 : 0)
    set('uRefract', r?.refract ?? 0)
    set('uMag', r?.magnify ?? 0)
    set('uDisp', r?.dispersion ?? 0)
    set('uBlurCenter', r?.blurCenter ?? 0)
    set('uBlurEdge', r?.blurEdge ?? 0)
    set('uBlurShift', Math.log2(Math.max((unit * dpr) / 2.27, 1e-3)))
    set('uFrost', r?.frost ?? 0)
    set('uSize', devW, devH)
    set('uUnit', unit * dpr)
    set('uDevicePx', 1 / (unit * dpr))
    set('uCenter', m.cx / unit, m.cy / unit)
    set('uHalf', Math.max(m.hx / unit, 0.5), Math.max(m.hy / unit, 0.5))
    const radius = Math.max(0, Math.min(m.radius, m.hx - 0.5, m.hy - 0.5) / unit)
    set('uRadius', radius)
    const band = r ? (m.band ?? 0) : 0
    set('uBand', band)
    set('uFieldRadius', Math.min(Math.max(radius, band), Math.max(0, (Math.min(m.hx, m.hy) - 0.5) / unit)))
    set('uBodyX', m.bodyX / unit)
    set('uDrop', (m.droplet?.x ?? 0) / unit, (m.droplet?.r ?? 0) / unit, (m.droplet?.k ?? 0) / unit)
    set('uBevel', Math.max(m.bevel, 2))
    set('uShadow', m.shadow * m.strength)
    set('uShadowSoft', m.shadowSoftness)
    set('uShadowOffset', m.shadowOffset)
    set('uSurface', m.surface[0], m.surface[1], m.surface[2])
    set('uColor', m.color[0], m.color[1], m.color[2])
    set('uEdgeClear', m.edgeClear)
    const bc = m.border ?? m.color
    set('uBorder', bc[0], bc[1], bc[2])
    set('uBorderWidth', m.border ? 1 / unit : 0)

    const dx = pointer.x - m.screenX
    const dy = pointer.y - m.screenY
    const lightMix = m.cursorLight ? pointer.mix : 0
    const aim = lightMix > 0 && Math.hypot(dx, dy) > 0.5 ? (Math.round(Math.atan2(dy, dx) * (360 / Math.PI)) * Math.PI) / 360 : -Math.PI / 2
    set('uLightDir', Math.cos(aim), Math.sin(aim))
    set('uLightMix', lightMix)

    let glow = m.glow
    if (!glow) {
      const f = flashes.get(v)
      if (f && f.glow.x > 0.004) {
        const tune = flashTune(f.small, f.brief)
        const k = Math.max(0.5, v.grow ?? 1)
        glow = { x: f.x / k, y: f.y / k, r: f.height * (tune.reach + tune.spread * clamp(f.spread.x)), amount: Math.max(0, f.glow.x) * tune.amount }
      }
    }
    set('uGlow', (glow?.x ?? 0) / unit, (glow?.y ?? 0) / unit, (glow?.r ?? 0) / unit, Math.max(0, glow?.amount ?? 0))

    let lit = lights.get(v)
    if (LIGHT.on && m.pointerLight !== false) {
      if (!lit) {
        const host = hostOf(v)
        lit = { glow: { x: 0, v: 0 }, x: 0, y: 0, press: false, key: false, free: !!host && getComputedStyle(host).pointerEvents === 'none', sx: 0, sy: 0, hx: 0, hy: 0, bodyX: 0 }
        lights.set(v, lit)
      }
      lit.sx = m.screenX + m.bodyX
      lit.sy = m.screenY
      lit.hx = m.hx
      lit.hy = m.hy
      lit.bodyX = m.bodyX
      const press = lit.press || (beam.id !== -1 && under(v, lit) && innermost(v))
      if (press !== lit.press) {
        relit = true
        if (press) { lit.x = beam.x - m.screenX; lit.y = beam.y - m.screenY }
      }
      lit.press = press
    }
    const shine = lit && LIGHT.on && m.pointerLight !== false ? clamp(lit.glow.x) : 0
    if (lit && shine > 0) {
      const pageL = 0.2126 * m.surface[0] + 0.7152 * m.surface[1] + 0.0722 * m.surface[2]
      const span = clamp(LIGHT.size * 2 * Math.max(m.hx, m.hy), LIGHT.sizeMin, LIGHT.sizeMax)
      set('uLight', lit.x / unit, lit.y / unit, span / unit, shine * clamp(lerp(LIGHT.strengthDark, LIGHT.strength, smooth(0.25, 0.6, pageL))))
    } else set('uLight', 0, 0, 1, 0)

    const totalLen = uniformCount * 4
    if (fresh && on.len === totalLen) {
      let same = true
      for (let i = 0; i < totalLen; i++) if (sent[i] !== on.sent[i]) { same = false; break }
      if (same) return
    }
    for (let i = 0; i < totalLen; i++) on.sent[i] = sent[i]
    on.len = totalLen

    if (glCanvas.width < devW || glCanvas.height < devH) {
      glCanvas.width = Math.max(glCanvas.width, devW)
      glCanvas.height = Math.max(glCanvas.height, devH)
    }
    gl.viewport(0, 0, devW, devH)
    gl.activeTexture(gl.TEXTURE0)
    if (p && layers) upload(p.back, layers.back.canvas, true)
    else gl.bindTexture(gl.TEXTURE_2D, p?.back.tex ?? blank.back)
    gl.activeTexture(gl.TEXTURE1)
    if (p && layers?.front && fronted) upload(p.front, layers.front.canvas, false)
    else gl.bindTexture(gl.TEXTURE_2D, (fronted && p?.front.tex) || blank.front)
    send()

    const only = shownOf(m, dpr, devW, devH)
    if (only) {
      gl.enable(gl.SCISSOR_TEST)
      gl.scissor(only.x, devH - only.y - only.h, only.w, only.h)
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    v.ctx.clearRect(0, 0, devW, devH)
    if (only) {
      gl.disable(gl.SCISSOR_TEST)
      v.ctx.drawImage(glCanvas, only.x, glCanvas.height - devH + only.y, only.w, only.h, only.x, only.y, only.w, only.h)
    } else v.ctx.drawImage(glCanvas, 0, glCanvas.height - devH, devW, devH, 0, 0, devW, devH)
    v.drawn?.()
  }

  let raf = 0
  let last = 0
  const frame = (now: number) => {
    raf = 0
    if (dead) return
    const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60
    last = now
    const still = reduced.matches
    const target = pointer.active && !still ? 1 : 0
    const before = pointer.mix
    pointer.mix += (target - pointer.mix) * Math.min(1, dt * 6)
    if (Math.abs(pointer.mix - target) < 0.002) pointer.mix = target
    const relight = pointer.moved || pointer.mix !== before
    pointer.moved = false
    let running = pointer.mix !== target

    for (const v of views) {
      const moving = v.step(dt, still) || stepPull(v, dt, still)
      const glowing = stepLight(v, dt, still) || stepFlash(v, dt, still)
      if (moving || glowing) running = true
      if (!v.visible) continue
      if (moving || glowing || v.dirty || relight) {
        const refresh = v.dirty
        v.dirty = false
        draw(v, refresh, moving || refresh)
      }
    }

    if (relit) running = true
    relit = false
    if (running) wake()
    else if (!raf) last = 0
  }

  const wake = () => { if (!raf && !dead) raf = requestAnimationFrame(frame) }
  const invalidateAll = () => { for (const v of views) v.dirty = true; wake() }
  const ac = new AbortController()
  const sig = ac.signal
  const releaseScratchBuffers = () => {
    for (const o of layersOf.values()) {
      o.back.canvas.width = o.back.canvas.height = 0
      if (o.front) o.front.canvas.width = o.front.canvas.height = 0
    }
    layersOf.clear()
    glCanvas.width = glCanvas.height = 1
  }

  window.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return
    pointer.x = e.clientX; pointer.y = e.clientY; pointer.active = true; pointer.moved = true; wake()
  }, { passive: true, signal: sig })
  document.documentElement.addEventListener('pointerleave', () => { pointer.active = false; pointer.moved = true; wake() }, { signal: sig })

  window.addEventListener('pointerdown', (e) => {
    if (!PULL.on || e.button !== 0 || reduced.matches || !(e.target instanceof Node)) return
    let held: GlassView | null = null, heldHost: HTMLElement | null = null
    for (const v of views) {
      const host = hostOf(v)
      if (v.pull !== true || !host || !host.contains(e.target) || host.matches(':disabled, [data-disabled], [aria-disabled="true"]')) continue
      if (pulls.get(v)?.by) return
      if (!heldHost || heldHost.contains(host)) { held = v; heldHost = host }
    }
    if (!held || !heldHost) return
    const p = pulledOf(held)
    if (!p.moved) {
      const own = getComputedStyle(heldHost).translate
      p.own = !own || own === 'none' ? null : own.split(' ')
    }
    const at = restOf(heldHost, p)
    p.by = { id: e.pointerId, x: e.clientX, y: e.clientY, nowX: e.clientX, nowY: e.clientY, cx: at.x, cy: at.y, lastX: at.x, lastY: at.y, size: Math.max(heldHost.offsetWidth, heldHost.offsetHeight) }
    p.driftX = p.driftY = 0
    held.held = true
    wake()
  }, { passive: true, capture: true, signal: sig })
  window.addEventListener('pointermove', (e) => {
    for (const p of pulls.values()) {
      if (p.by?.id !== e.pointerId) continue
      p.by.nowX = e.clientX; p.by.nowY = e.clientY; wake()
    }
  }, { passive: true, capture: true, signal: sig })
  const unhold = (e: PointerEvent) => {
    for (const [v, p] of pulls) if (p.by?.id === e.pointerId) { p.by = null; v.held = false; wake() }
  }
  window.addEventListener('pointerup', unhold, { passive: true, capture: true, signal: sig })
  window.addEventListener('pointercancel', unhold, { passive: true, capture: true, signal: sig })

  const lightMoved = () => { pointer.moved = true; wake() }
  window.addEventListener('pointermove', (e) => {
    if (!LIGHT.on || e.pointerId !== beam.id) return
    beam.x = e.clientX; beam.y = e.clientY; beam.over = e.target; lightMoved()
  }, { passive: true, capture: true, signal: sig })
  window.addEventListener('pointerdown', (e) => {
    if (!LIGHT.on || e.button !== 0) return
    beam.x = e.clientX; beam.y = e.clientY; beam.over = e.target; beam.id = e.pointerId; lightMoved()
  }, { passive: true, capture: true, signal: sig })
  const lift = (e: PointerEvent) => {
    if (e.pointerId !== beam.id) return
    beam.id = -1
    for (const s of lights.values()) s.press = false
    lightMoved()
  }
  window.addEventListener('pointerup', lift, { passive: true, capture: true, signal: sig })
  window.addEventListener('pointercancel', lift, { passive: true, capture: true, signal: sig })

  window.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !(e.target instanceof Node)) return
    let hit: GlassView | null = null, hitHost: HTMLElement | null = null
    for (const v of views) {
      if (v.button !== true) continue
      const host = hostOf(v)
      if (!host || host.matches(':disabled, [data-disabled], [aria-disabled="true"]') || !host.contains(e.target)) continue
      if (!hitHost || hitHost.contains(host)) { hit = v; hitHost = host }
    }
    const f = hit && flash(hit, e.clientX, e.clientY)
    if (f) f.by = e.pointerId
  }, { passive: true, capture: true, signal: sig })
  const unflash = (e: PointerEvent) => {
    for (const f of flashes.values()) if (f.by === e.pointerId) { f.by = -1; wake() }
  }
  window.addEventListener('pointerup', unflash, { passive: true, capture: true, signal: sig })
  window.addEventListener('pointercancel', unflash, { passive: true, capture: true, signal: sig })

  const onKey = (e: KeyboardEvent) => {
    if (e.key !== ' ' && e.key !== 'Enter') return
    const down = e.type === 'keydown'
    if (down && e.repeat) return
    if (!down) {
      for (const f of flashes.values()) f.key = false
      for (const s of lights.values()) s.key = false
      return wake()
    }
    const focused = document.activeElement
    if (!focused) return
    for (const v of views) {
      if (v.button !== true) continue
      const host = hostOf(v)
      if (!host || host.matches(':disabled, [data-disabled], [aria-disabled="true"]') || !focused.contains(v.canvas)) continue
      const f = flash(v)
      if (f) f.key = true
    }
    if (LIGHT.on) {
      for (const [v, s] of lights) {
        const heldNow = !s.free && focused.contains(v.canvas)
        if (heldNow && !s.key && !s.press) { s.x = s.bodyX; s.y = 0 }
        s.key = heldNow
      }
    }
    wake()
  }
  window.addEventListener('keydown', onKey, { capture: true, signal: sig })
  window.addEventListener('keyup', onKey, { capture: true, signal: sig })
  window.addEventListener('focusout', () => {
    for (const f of flashes.values()) f.key = false
    for (const s of lights.values()) s.key = false
    wake()
  }, { capture: true, signal: sig })

  const moRoot = new MutationObserver(invalidateAll)
  moRoot.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme', 'style'] })
  const moBody = new MutationObserver(invalidateAll)
  moBody.observe(document.body, { attributes: true, attributeFilter: ['data-theme'], subtree: true })
  const colorSchemeQuery = window.matchMedia('(prefers-color-scheme: dark)')
  colorSchemeQuery.addEventListener('change', invalidateAll, { signal: sig })
  window.addEventListener('resize', invalidateAll, { passive: true, signal: sig })
  glCanvas.addEventListener('webglcontextlost', () => {
    dead = true
    if (raf) {
      cancelAnimationFrame(raf)
      raf = 0
    }
    ac.abort()
    moRoot.disconnect()
    moBody.disconnect()
    for (const v of views) { v.lost(); v.ctx.clearRect(0, 0, v.canvas.width, v.canvas.height) }
    for (const [v, p] of pulls) {
      const host = hostOf(v)
      v.held = false
      if (host && p.moved) host.style.translate = ''
      if (host && p.scaled) host.style.scale = ''
    }
    views.clear()
    lights.clear()
    flashes.clear()
    pulls.clear()
    painted.clear()
    releaseScratchBuffers()
    engine = undefined
  }, { once: true })

  return {
    add: (v) => { views.add(v); wake() },
    remove: (v) => {
      views.delete(v); lights.delete(v); flashes.delete(v)
      const pulled = pulls.get(v)
      if (pulled) {
        pulls.delete(v); v.held = false
        const host = hostOf(v)
        if (host && pulled.moved) host.style.translate = ''
        if (host && pulled.scaled) host.style.scale = ''
      }
      const p = painted.get(v)
      if (p) {
        painted.delete(v)
        gl.deleteTexture(p.back.tex)
        gl.deleteTexture(p.front.tex)
      }
      if (views.size === 0) {
        releaseScratchBuffers()
      }
    },
    wake,
    light: (v, how) => { flash(v, undefined, undefined, how?.brief) },
    lit: (v) => (flashes.get(v)?.glow.x ?? 0) > 0.004 || (lights.get(v)?.glow.x ?? 0) > 0.004,
    resolveColor,
  }
}

let engine: GlassEngine | null | undefined

export function getGlassEngine(): GlassEngine | null {
  if (typeof window === 'undefined') return null
  if (engine === undefined) engine = createEngine()
  return engine
}
