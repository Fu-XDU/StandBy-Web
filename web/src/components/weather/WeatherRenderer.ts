import { CLOUD_TEXTURES, SPRITES, tileSrc } from './assets'
import { BASE_SCALE, CLOUD_HEIGHT, CLOUD_TOP, CONDITIONS, DH, DW } from './conditions'
import {
  FS_CLOUD_FIELD,
  FS_PART,
  FS_SKY,
  FS_TILE,
  VS_FULL,
  VS_PART,
} from './shaders'
import type {
  CloudTextureKey,
  ConditionKey,
  ConditionSpec,
  FadeSpec,
  FrameStats,
  KeyframesSpec,
  SpriteKey,
} from './types'

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  s: number
  a: number
  age: number
  life: number
}

/** 实例池上限：宽屏 + heavyRain 时粒子总数可达 1 万以上 */
const MAX_INST = 24576
const STATS_INTERVAL = 0.2

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
const mod1 = (v: number) => {
  const r = v % 1
  return r < 0 ? r + 1 : r
}

function hex2rgb(h: string): [number, number, number] {
  const v = parseInt(h.slice(1), 16)
  return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255]
}

function compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const s = gl.createShader(type)
  if (!s) throw new Error('无法创建 shader')
  gl.shaderSource(s, src)
  gl.compileShader(s)
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    throw new Error(`${gl.getShaderInfoLog(s)}\n${src}`)
  }
  return s
}

function linkProgram(gl: WebGL2RenderingContext, vsSrc: string, fsSrc: string): WebGLProgram {
  const p = gl.createProgram()
  if (!p) throw new Error('无法创建 program')
  gl.attachShader(p, compileShader(gl, gl.VERTEX_SHADER, vsSrc))
  gl.attachShader(p, compileShader(gl, gl.FRAGMENT_SHADER, fsSrc))
  gl.linkProgram(p)
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(p) ?? 'program link failed')
  }
  return p
}

function loadTexture(
  gl: WebGL2RenderingContext,
  src: string,
  wrapS: number = gl.REPEAT,
  wrapT: number = gl.REPEAT,
): Promise<WebGLTexture> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      const tex = gl.createTexture()
      if (!tex) {
        reject(new Error('无法创建纹理'))
        return
      }
      gl.bindTexture(gl.TEXTURE_2D, tex)
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrapS)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrapT)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
      gl.generateMipmap(gl.TEXTURE_2D)
      resolve(tex)
    }
    img.onerror = () => reject(new Error(`贴图加载失败：${src}`))
    img.src = src
  })
}

/** valueOverDistance：锚在左上角 (0,0)，[0.65, 1, 0] 三段线性 */
function fadeAt(x: number, y: number, f: FadeSpec, worldW: number, viewH: number): number {
  // 画布不再随视口缩放，把 x/y 分别压回 640×1136 的设计比例，
  // 让 radial 淡出始终铺满整个视口（底部淡出到 0，右上角不被衰减成透明）
  const fx = worldW > DW ? (x * DW) / worldW : x
  const fy = (y * DH) / (viewH > 0 ? viewH : DH)
  const n = clamp01(Math.hypot(fx, fy) / f.falloff)
  const v = f.values
  return n < 0.5
    ? v[0] + (v[1] - v[0]) * (n / 0.5)
    : v[1] + (v[2] - v[1]) * ((n - 0.5) / 0.5)
}

/** 关键帧线性插值（keyTimes 非均匀） */
function kfAt(kf: KeyframesSpec, t: number): number {
  const u = (t % kf.dur) / kf.dur
  for (let i = 1; i < kf.kt.length; i++) {
    if (u <= kf.kt[i]!) {
      const t0 = kf.kt[i - 1]!
      const t1 = kf.kt[i]!
      const v0 = kf.val[i - 1]!
      const v1 = kf.val[i]!
      return v0 + (v1 - v0) * ((u - t0) / Math.max(t1 - t0, 1e-6))
    }
  }
  return kf.val[kf.val.length - 1]!
}

/**
 * caml 场景的 WebGL2 重放器。与框架无关：
 * - resize(w, h, dpr) 由外部（ResizeObserver）喂入
 * - setCondition(key) 切换天气
 * - start() / stop() 控制 rAF
 * - onStats 每 ~200ms 回调一次，供 HUD 使用
 */
export class WeatherRenderer {
  onStats: ((s: FrameStats) => void) | null = null

  private readonly canvas: HTMLCanvasElement
  private readonly gl: WebGL2RenderingContext

  private readonly pSky: WebGLProgram
  private readonly pTile: WebGLProgram
  private readonly pPart: WebGLProgram
  private readonly pCloud: WebGLProgram

  private readonly uSky: {
    stops: WebGLUniformLocation | null
    n: WebGLUniformLocation | null
    glow: WebGLUniformLocation | null
    aspect: WebGLUniformLocation | null
  }
  private readonly uTile: {
    vp: WebGLUniformLocation | null
    map: WebGLUniformLocation | null
    period: WebGLUniformLocation | null
    scroll: WebGLUniformLocation | null
    opacity: WebGLUniformLocation | null
    tex: WebGLUniformLocation | null
  }
  private readonly uPart: {
    xf: WebGLUniformLocation | null
    oy: WebGLUniformLocation | null
    sprite: WebGLUniformLocation | null
    tex: WebGLUniformLocation | null
  }
  private readonly uCloud: {
    vp: WebGLUniformLocation | null
    map: WebGLUniformLocation | null
    layer: WebGLUniformLocation | null
    shape: WebGLUniformLocation | null
    shadow: WebGLUniformLocation | null
    light: WebGLUniformLocation | null
    opacity: WebGLUniformLocation | null
    tex: WebGLUniformLocation | null
  }

  private readonly partVAO: WebGLVertexArrayObject | null
  private readonly cornerBuf: WebGLBuffer | null
  private readonly instBuf: WebGLBuffer | null
  private readonly instData = new Float32Array(MAX_INST * 4)
  private readonly skyStopsBuf = new Float32Array(6 * 4)

  private tex: {
    tile: WebGLTexture
    of: Record<SpriteKey, WebGLTexture>
    clouds: Record<CloudTextureKey, WebGLTexture>
  } | null = null
  private loaded = false

  private curKey: ConditionKey = 'rain'
  private cond: ConditionSpec = CONDITIONS.rain
  private pools: Particle[][] = []
  private acc: number[] = []
  private simT = 0
  /** 运行时云量覆盖（0..1）；null 表示用当前条件的默认云量 */
  private coverOverride: number | null = null
  /** 运行时云层纵向偏移（设计单位）：整体平移云层位置，不改变云层高度/尺度 */
  private cloudShift = 0

  private cssW = 0
  private cssH = 0
  private dpr = 1
  private scale = BASE_SCALE
  private ox = 0
  private oy = 0
  /** 视口在设计单位下的宽高（内容露出范围） */
  private vwd = DW
  private vhd = DH
  /** 世界宽度：宽屏向右延伸，窄屏固定 640 */
  private ww = DW
  private spanLeft = 0
  private spanWidth = 660
  private birthScale = 1

  private running = false
  private raf = 0
  private last = 0
  private fps = 60
  private lastStats = 0
  private resizeTimer: ReturnType<typeof setTimeout> | null = null
  private destroyed = false

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    const gl = canvas.getContext('webgl2', {
      antialias: false,
      alpha: false,
      premultipliedAlpha: false,
      powerPreference: 'high-performance',
    })
    if (!gl) {
      throw new Error('这个 demo 需要 WebGL2（请用较新的 Chrome / Safari / Firefox 打开）。')
    }
    this.gl = gl

    const loc = (p: WebGLProgram, name: string) => gl.getUniformLocation(p, name)

    this.pSky = linkProgram(gl, VS_FULL, FS_SKY)
    this.uSky = {
      stops: loc(this.pSky, 'u_stops'),
      n: loc(this.pSky, 'u_n'),
      glow: loc(this.pSky, 'u_glow'),
      aspect: loc(this.pSky, 'u_aspect'),
    }

    this.pTile = linkProgram(gl, VS_FULL, FS_TILE)
    this.uTile = {
      vp: loc(this.pTile, 'u_vp'),
      map: loc(this.pTile, 'u_map'),
      period: loc(this.pTile, 'u_period'),
      scroll: loc(this.pTile, 'u_scroll'),
      opacity: loc(this.pTile, 'u_opacity'),
      tex: loc(this.pTile, 'u_tex'),
    }

    this.pPart = linkProgram(gl, VS_PART, FS_PART)
    this.uPart = {
      xf: loc(this.pPart, 'u_xf'),
      oy: loc(this.pPart, 'u_oy'),
      sprite: loc(this.pPart, 'u_sprite'),
      tex: loc(this.pPart, 'u_tex'),
    }

    this.pCloud = linkProgram(gl, VS_FULL, FS_CLOUD_FIELD)
    this.uCloud = {
      vp: loc(this.pCloud, 'u_vp'),
      map: loc(this.pCloud, 'u_map'),
      layer: loc(this.pCloud, 'u_layer'),
      shape: loc(this.pCloud, 'u_shape'),
      shadow: loc(this.pCloud, 'u_shadow'),
      light: loc(this.pCloud, 'u_light'),
      opacity: loc(this.pCloud, 'u_opacity'),
      tex: loc(this.pCloud, 'u_tex'),
    }

    // 粒子 VAO：角点 + 实例数据
    const partVAO = gl.createVertexArray()
    const cornerBuf = gl.createBuffer()
    const instBuf = gl.createBuffer()
    gl.bindVertexArray(partVAO)
    gl.bindBuffer(gl.ARRAY_BUFFER, cornerBuf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    gl.bindBuffer(gl.ARRAY_BUFFER, instBuf)
    gl.bufferData(gl.ARRAY_BUFFER, this.instData.byteLength, gl.DYNAMIC_DRAW)
    gl.enableVertexAttribArray(1)
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 16, 0)
    gl.vertexAttribDivisor(1, 1)
    gl.bindVertexArray(null)
    this.partVAO = partVAO
    this.cornerBuf = cornerBuf
    this.instBuf = instBuf
  }

  /** 加载贴图（tile + 两种粒子贴图 + VFX 云层），完成后才能 start() */
  async load(): Promise<void> {
    const gl = this.gl
    const cloudEntries = Object.entries(CLOUD_TEXTURES) as [
      CloudTextureKey,
      { src: string; w: number; h: number },
    ][]
    const [tile, drop, snow, cloudList] = await Promise.all([
      loadTexture(gl, tileSrc),
      loadTexture(gl, SPRITES.drop.src),
      loadTexture(gl, SPRITES.snow.src),
      Promise.all(
        cloudEntries.map(([, meta]) => loadTexture(gl, meta.src, gl.REPEAT, gl.CLAMP_TO_EDGE)),
      ),
    ])
    if (this.destroyed) {
      gl.deleteTexture(tile)
      gl.deleteTexture(drop)
      gl.deleteTexture(snow)
      for (const t of cloudList) gl.deleteTexture(t)
      return
    }
    const clouds = {} as Record<CloudTextureKey, WebGLTexture>
    cloudEntries.forEach(([key], i) => {
      clouds[key] = cloudList[i]!
    })
    this.tex = { tile, of: { drop, snow }, clouds }
    this.loaded = true
  }

  /**
   * 固定基准缩放：横纵都不随视口变化，视口只决定露出多少内容。
   * 横向：宽屏向右延伸；窄屏保持 640 画布居中裁切。
   * 纵向：顶部对齐，高屏向下延伸，矮屏裁掉底部。
   */
  resize(cssW: number, cssH: number, dpr: number): void {
    this.cssW = Math.max(1, cssW)
    this.cssH = Math.max(1, cssH)
    this.dpr = Math.min(dpr || 1, 2)
    this.canvas.width = Math.round(this.cssW * this.dpr)
    this.canvas.height = Math.round(this.cssH * this.dpr)

    this.scale = BASE_SCALE
    this.vwd = this.cssW / this.scale
    this.vhd = this.cssH / this.scale
    this.ww = Math.max(DW, this.vwd)
    this.ox = this.vwd >= DW ? 0 : (this.cssW - DW * this.scale) / 2
    this.oy = 0
    this.updateSpan()

    // 拖拽结束后重置一次：新露出的区域直接填满稳态密度（否则雪要等 4~6 秒才铺满）
    if (this.loaded && !this.destroyed) {
      if (this.resizeTimer !== null) clearTimeout(this.resizeTimer)
      this.resizeTimer = setTimeout(() => {
        this.resizeTimer = null
        if (!this.destroyed) this.resetCondition(this.curKey)
      }, 120)
    }
  }

  setCondition(k: ConditionKey): void {
    if (this.destroyed) return
    this.resetCondition(k)
  }

  /** 运行时设置云量（0..1）；传 null 恢复用条件默认云量 */
  setCloudCover(v: number | null): void {
    this.coverOverride = v === null ? null : clamp01(v)
  }

  /** 运行时调整云层位置：dy 为设计单位偏移，负值向上（云更高）、正值向下（云更低） */
  setCloudShift(dy: number): void {
    this.cloudShift = Math.min(600, Math.max(-600, dy))
  }

  start(): void {
    if (this.running || this.destroyed) return
    this.running = true
    this.last = performance.now()
    this.lastStats = 0
    this.raf = requestAnimationFrame(this.frame)
  }

  stop(): void {
    this.running = false
    if (this.raf) {
      cancelAnimationFrame(this.raf)
      this.raf = 0
    }
  }

  destroy(): void {
    if (this.destroyed) return
    this.destroyed = true
    this.stop()
    if (this.resizeTimer !== null) {
      clearTimeout(this.resizeTimer)
      this.resizeTimer = null
    }
    this.onStats = null
    const gl = this.gl
    if (this.tex) {
      gl.deleteTexture(this.tex.tile)
      gl.deleteTexture(this.tex.of.drop)
      gl.deleteTexture(this.tex.of.snow)
      for (const t of Object.values(this.tex.clouds)) gl.deleteTexture(t)
      this.tex = null
    }
    gl.deleteBuffer(this.instBuf)
    gl.deleteBuffer(this.cornerBuf)
    gl.deleteVertexArray(this.partVAO)
    gl.deleteProgram(this.pSky)
    gl.deleteProgram(this.pTile)
    gl.deleteProgram(this.pPart)
    gl.deleteProgram(this.pCloud)
    gl.getExtension('WEBGL_lose_context')?.loseContext()
  }

  private updateSpan(): void {
    const em = this.cond.emitter
    const rightMargin = em.x0 + em.width - DW // rain: 10，snow: 30
    const right = Math.max(DW, this.ww) + rightMargin
    this.spanLeft = em.x0
    this.spanWidth = right - this.spanLeft
    this.birthScale = this.spanWidth / em.width // 发射线变长多少倍，出生率就乘多少 → 面密度不变
  }

  private resetCondition(k: ConditionKey): void {
    this.curKey = k
    this.cond = CONDITIONS[k]
    this.pools = this.cond.emitter.cells.map(() => [])
    this.acc = this.cond.emitter.cells.map(() => 0)
    this.simT = 0
    this.updateSpan()
    // 预热到稳态（对应 caml 里 beginTime=-100/-30 的作用）
    const steps = Math.round((this.cond.emitter.prewarm || 2) * 60)
    for (let i = 0; i < steps; i++) this.step(1 / 60)
  }

  private frame = (now: number): void => {
    if (!this.running) return
    const dt = Math.min((now - this.last) / 1000, 0.05)
    this.last = now
    this.fps += (1 / Math.max(dt, 1e-3) - this.fps) * 0.05
    const n = document.hidden ? 0 : this.step(dt)
    if (this.loaded) this.draw(n)
    if (now - this.lastStats > STATS_INTERVAL * 1000) {
      this.lastStats = now
      this.emitStats(n)
    }
    this.raf = requestAnimationFrame(this.frame)
  }

  private step(dt: number): number {
    const em = this.cond.emitter
    const cells = em.cells
    const ts = em.timeScale || 1
    const dts = dt * ts
    this.simT += dts
    const waveAx = em.wave ? em.wave.force * Math.sin(2 * Math.PI * em.wave.frequency * this.simT) : 0
    let n = 0

    for (let ci = 0; ci < cells.length; ci++) {
      const c = cells[ci]!
      const pool = this.pools[ci]!
      let a = this.acc[ci]! + c.birthRate * em.birthMul * this.birthScale * dts
      while (a >= 1) {
        a -= 1
        if (pool.length >= MAX_INST) break
        const ang = (Math.random() * 2 - 1) * (c.emitRange || 0)
        const v = c.velocity + (Math.random() - 0.5) * c.velocityRange
        pool.push({
          x: this.spanLeft + Math.random() * this.spanWidth,
          y: em.y,
          vx: v * Math.sin(ang),
          vy: v * Math.cos(ang),
          s: c.scale + (Math.random() - 0.5) * c.scaleRange,
          a: clamp01(c.alpha + (Math.random() - 0.5) * (c.alphaRange || 0)),
          age: 0,
          life: c.lifetime,
        })
      }
      this.acc[ci] = a

      const xAcc = c.kf ? kfAt(c.kf, this.simT) : c.xAcc || 0
      const yAcc = c.yAcc || 0
      let j = 0
      for (let i = 0; i < pool.length; i++) {
        const p = pool[i]!
        p.vx += (xAcc + waveAx) * dts
        p.vy += yAcc * dts
        p.x += p.vx * dts
        p.y += p.vy * dts
        p.age += dts
        if (
          p.age > p.life ||
          p.y > this.vhd + 160 ||
          p.x < this.spanLeft - 240 ||
          p.x > this.spanLeft + this.spanWidth + 240
        ) {
          continue
        }
        pool[j++] = p
        if (n < MAX_INST) {
          const o = n * 4
          this.instData[o] = p.x
          this.instData[o + 1] = p.y
          this.instData[o + 2] = p.s
          this.instData[o + 3] = p.a * (em.fade ? fadeAt(p.x, p.y, em.fade, this.ww, this.vhd) : 1)
          n++
        }
      }
      pool.length = j
    }
    return n
  }

  private draw(nInst: number): void {
    const gl = this.gl
    const tex = this.tex
    if (!tex) return

    gl.viewport(0, 0, this.canvas.width, this.canvas.height)
    gl.disable(gl.BLEND)
    gl.disable(gl.DEPTH_TEST)

    // 1) 天空渐变（全屏三角）
    {
      const sky = this.cond.sky
      const st = sky.stops
      this.skyStopsBuf.fill(0)
      st.forEach(([pos, hex], i) => {
        const [r, g, b] = hex2rgb(hex)
        this.skyStopsBuf.set([r, g, b, pos], i * 4)
      })
      gl.useProgram(this.pSky)
      gl.uniform4fv(this.uSky.stops, this.skyStopsBuf)
      gl.uniform1i(this.uSky.n, st.length)
      gl.uniform1f(this.uSky.glow, sky.glow)
      gl.uniform1f(this.uSky.aspect, this.cssW / Math.max(this.cssH, 1))
      gl.bindVertexArray(null)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }

    gl.enable(gl.BLEND)
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)

    // 2) VFX 云层（真实解码云贴图，位于天空与 caml 降水层之间）
    this.drawClouds()

    // 3) Tile 层：重复平铺 + 向下滚动
    if (this.cond.tiles.length) {
      gl.useProgram(this.pTile)
      gl.uniform2f(this.uTile.vp, this.cssW, this.cssH)
      gl.uniform3f(this.uTile.map, this.scale, this.ox, this.oy)
      gl.uniform1i(this.uTile.tex, 0)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, tex.tile)
      gl.bindVertexArray(null)
      for (const t of this.cond.tiles) {
        gl.uniform1f(this.uTile.period, t.period)
        gl.uniform1f(this.uTile.scroll, (this.simT * t.speed) % t.period)
        gl.uniform1f(this.uTile.opacity, t.opacity)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
      }
    }

    // 3) 粒子：instanced quad
    if (nInst > 0) {
      const sp = SPRITES[this.cond.sprite]
      gl.useProgram(this.pPart)
      gl.uniform4f(this.uPart.xf, this.scale, this.ox, this.cssW, this.cssH)
      gl.uniform1f(this.uPart.oy, this.oy)
      gl.uniform2f(this.uPart.sprite, sp.w, sp.h)
      gl.uniform1i(this.uPart.tex, 0)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, tex.of[this.cond.sprite])
      gl.bindVertexArray(this.partVAO)
      gl.bindBuffer(gl.ARRAY_BUFFER, this.instBuf)
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.instData.subarray(0, nInst * 4))
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, nInst)
      gl.bindVertexArray(null)
    }
  }

  /** VFX 云层：上半屏云场，按当前云量做阈值裁剪，图层叠加 */
  private drawClouds(): void {
    const gl = this.gl
    const tex = this.tex
    if (!tex) return
    const clouds = this.cond.vfx.clouds
    if (!clouds.length) return
    const cover = this.coverOverride ?? this.cond.vfx.cover
    if (cover <= 0) return

    gl.bindVertexArray(null)
    for (const c of clouds) {
      const eff = clamp01(cover * (c.weight ?? 1))
      if (eff <= 0.001) continue
      const cloudTex = tex.clouds[c.tex]
      const meta = CLOUD_TEXTURES[c.tex]
      const [sr, sg, sb] = hex2rgb(c.shadow)
      const [lr, lg, lb] = hex2rgb(c.light)
      const period = (CLOUD_HEIGHT * meta.w) / meta.h
      const offset = mod1(c.phase + (this.simT * c.speed) / period)
      gl.useProgram(this.pCloud)
      gl.uniform2f(this.uCloud.vp, this.cssW, this.cssH)
      gl.uniform3f(this.uCloud.map, this.scale, this.ox, this.oy)
      // 所有层共用 CLOUD_TOP / CLOUD_HEIGHT；云高滑杆只在此基础上整体平移
      gl.uniform4f(this.uCloud.layer, period, CLOUD_TOP + this.cloudShift, CLOUD_HEIGHT, offset)
      gl.uniform4f(this.uCloud.shape, eff, c.taper ?? 0.42, c.soft ?? 0.09, 0.06)
      gl.uniform3f(this.uCloud.shadow, sr, sg, sb)
      gl.uniform3f(this.uCloud.light, lr, lg, lb)
      gl.uniform1f(this.uCloud.opacity, c.opacity)
      gl.uniform1i(this.uCloud.tex, 0)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, cloudTex)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
  }

  private emitStats(instances: number): void {
    if (!this.onStats) return
    const t = this.cond.tiles[0]
    this.onStats({
      key: this.curKey,
      cells: this.cond.emitter.cells.length,
      clouds: this.cond.vfx.clouds.length,
      cover: this.coverOverride ?? this.cond.vfx.cover,
      cloudShift: this.cloudShift,
      viewW: this.vwd,
      viewH: this.vhd,
      scale: this.scale,
      birthScale: this.birthScale,
      instances,
      fps: this.fps,
      time: this.simT,
      tile: t
        ? {
            period: t.period,
            speed: t.speed,
            opacity: t.opacity,
            scroll: (this.simT * t.speed) % t.period,
          }
        : null,
    })
  }
}
