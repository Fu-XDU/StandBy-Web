import {
  BACKDROPS,
  CLOUD_TEXTURES,
  FLICKERS,
  GLOWS,
  MOON_PHASES,
  SPRITES,
  TILE_TEXTURES,
  boltSrc,
  lensFlareSrc,
  meteorSrc,
  rainbowSrc,
  scatteredFlashSrc,
  sunRaysSrc,
} from './assets'
import { BASE_SCALE, CLOUD_HEIGHT, CLOUD_TOP, DH, DW, SCENES } from './conditions'
import {
  DEFAULT_WEATHER_PARAMS,
  POLLUTANT_VEIL_RGB,
  PRECIP_REF_PCT,
  aqiVeilAmount,
  isPrecipScene,
  moonIlluminationOf,
  moonPhaseIndex,
  windScreenVector,
} from './params'
import {
  FS_BACKDROP,
  FS_CLOUD_FIELD,
  FS_GLOW,
  FS_OVERLAY,
  FS_PART,
  FS_RECT,
  FS_SKY,
  FS_TILE,
  VS_FULL,
  VS_PART,
} from './shaders'
import type {
  BackdropKey,
  CloudTextureKey,
  FadeSpec,
  FrameStats,
  GlowTextureKey,
  KeyframesSpec,
  SceneKey,
  SpriteKey,
  SpriteMeta,
  TimeOfDay,
  TileTextureKey,
  WeatherParams,
  WeatherVariant,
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
/** 星星精灵数量上限 */
const MAX_STARS = 480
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
 * 天气场景的 WebGL2 重放器。与框架无关：
 * - resize(w, h, dpr) 由外部（ResizeObserver）喂入
 * - setCondition(scene, tod) 切换场景 + 白天/夜晚形态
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
  private readonly pOverlay: WebGLProgram
  private readonly pBackdrop: WebGLProgram
  private readonly pGlow: WebGLProgram
  private readonly pRect: WebGLProgram

  private readonly uSky: {
    stops: WebGLUniformLocation | null
    n: WebGLUniformLocation | null
    glow: WebGLUniformLocation | null
    aspect: WebGLUniformLocation | null
    yMap: WebGLUniformLocation | null
    time: WebGLUniformLocation | null
    star: WebGLUniformLocation | null
    sun: WebGLUniformLocation | null
    sunColor: WebGLUniformLocation | null
    rays: WebGLUniformLocation | null
    moon: WebGLUniformLocation | null
    moonLight: WebGLUniformLocation | null
    body: WebGLUniformLocation | null
    veil: WebGLUniformLocation | null
    flash: WebGLUniformLocation | null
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
    tint: WebGLUniformLocation | null
    tex: WebGLUniformLocation | null
    sheet: WebGLUniformLocation | null
    time: WebGLUniformLocation | null
  }
  private readonly uCloud: {
    vp: WebGLUniformLocation | null
    map: WebGLUniformLocation | null
    layer: WebGLUniformLocation | null
    shape: WebGLUniformLocation | null
    shadow: WebGLUniformLocation | null
    light: WebGLUniformLocation | null
    opacity: WebGLUniformLocation | null
    flash: WebGLUniformLocation | null
    tex: WebGLUniformLocation | null
  }
  private readonly uOverlay: {
    opacity: WebGLUniformLocation | null
    tex: WebGLUniformLocation | null
    yMap: WebGLUniformLocation | null
  }
  private readonly uBackdrop: {
    vp: WebGLUniformLocation | null
    map: WebGLUniformLocation | null
    rect: WebGLUniformLocation | null
    fade: WebGLUniformLocation | null
    opacity: WebGLUniformLocation | null
    tint: WebGLUniformLocation | null
    cover: WebGLUniformLocation | null
    density: WebGLUniformLocation | null
    tex: WebGLUniformLocation | null
  }
  private readonly uRect: {
    vp: WebGLUniformLocation | null
    map: WebGLUniformLocation | null
    rect: WebGLUniformLocation | null
    opacity: WebGLUniformLocation | null
    tex: WebGLUniformLocation | null
  }
  private readonly uGlow: {
    quad: WebGLUniformLocation | null
    rot: WebGLUniformLocation | null
    gain: WebGLUniformLocation | null
    tex: WebGLUniformLocation | null
  }

  private readonly partVAO: WebGLVertexArrayObject | null
  private readonly cornerBuf: WebGLBuffer | null
  private readonly instBuf: WebGLBuffer | null
  private readonly skyStopsBuf = new Float32Array(6 * 4)
  /** 星星基础数据（x, y, scale, alpha），以及每帧写入的强度缓冲 */
  private readonly starBase = new Float32Array(MAX_STARS * 4)
  private readonly starBuf = new Float32Array(MAX_STARS * 4)
  private starCount = 0

  private tex: {
    tiles: Record<TileTextureKey, WebGLTexture>
    moonPhases: WebGLTexture[]
    rays: WebGLTexture
    meteor: WebGLTexture
    flare: WebGLTexture
    bolt: WebGLTexture
    rainbow: WebGLTexture
    scatteredFlash: WebGLTexture
    glows: Record<GlowTextureKey, WebGLTexture>
    backdrops: Record<BackdropKey, WebGLTexture>
    flickers: Record<'day' | 'night', WebGLTexture[]>
    of: Record<SpriteKey, WebGLTexture>
    clouds: Record<CloudTextureKey, WebGLTexture>
  } | null = null
  private loaded = false

  private curKey: SceneKey = 'rain'
  private curTod: TimeOfDay = 'day'
  private cond: WeatherVariant = SCENES.rain.day
  private pools: Particle[][] = []
  private acc: number[] = []
  private cellSprites: SpriteKey[] = []
  private batches = new Map<SpriteKey, { data: Float32Array; count: number }>()
  private simT = 0
  /** 运行时云量覆盖（0..1）；null 表示用当前条件的默认云量 */
  private coverOverride: number | null = null
  /** 运行时云层纵向偏移（设计单位）：整体平移云层位置，不改变云层高度/尺度 */
  private cloudShift = 0
  /** 运行时气象参数（和风 API 字段模拟） */
  private params: WeatherParams = { ...DEFAULT_WEATHER_PARAMS }
  /** 风驱动的云层累计水平位移（设计单位），避免风速变化时云层跳变 */
  private cloudDrift = 0
  /** 由 params 派生的渲染量 */
  private windVx = 0
  private windVy = 0
  private cloudWind = 0
  private precipMul = 1
  /** 降水强度对粒子透明度与平铺层的倍率（基准强度 1.0 时均为 1，不改变既有画面） */
  private alphaMul = 1
  private tileMul = 1
  private runtimeVeils: { color: [number, number, number]; amount: number }[] = []
  private sunDim = 1
  private starDim = 1
  private moonDim = 1
  private moonUp = false
  private moonU = 0.5
  private moonPhaseIdx = 14
  private moonIllum = 1

  private flash = 0
  private flashTimer = 0
  /** 闪烁层动画播放进度（闪电触发后按帧率推进） */
  private flickerT = 0
  private flickerCx = 0.5
  private bolts: { x: number; y: number; size: number }[] = []
  private scatterFlashes: { x: number; y: number; size: number }[] = []
  private meteorTimer = Infinity
  /** 自动流星和手动预览各自独立播放。 */
  private readonly meteors: { x: number; y: number; vx: number; vy: number; age: number; life: number }[] = []

  private cssW = 0
  private cssH = 0
  private dpr = 1
  private scale = BASE_SCALE
  private ox = 0
  private oy = 0
  /** 视口顶边的设计坐标 y。围绕设计画布中线变化，且不低于云层顶。 */
  private viewTop = 0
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
      yMap: loc(this.pSky, 'u_yMap'),
      time: loc(this.pSky, 'u_time'),
      star: loc(this.pSky, 'u_star'),
      sun: loc(this.pSky, 'u_sun'),
      sunColor: loc(this.pSky, 'u_sunColor'),
      rays: loc(this.pSky, 'u_rays'),
      moon: loc(this.pSky, 'u_moon'),
      moonLight: loc(this.pSky, 'u_moonLight'),
      body: loc(this.pSky, 'u_body'),
      veil: loc(this.pSky, 'u_veil'),
      flash: loc(this.pSky, 'u_flash'),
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
      tint: loc(this.pPart, 'u_tint'),
      tex: loc(this.pPart, 'u_tex'),
      sheet: loc(this.pPart, 'u_sheet'),
      time: loc(this.pPart, 'u_time'),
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
      flash: loc(this.pCloud, 'u_flash'),
      tex: loc(this.pCloud, 'u_tex'),
    }

    this.pOverlay = linkProgram(gl, VS_FULL, FS_OVERLAY)
    this.uOverlay = {
      opacity: loc(this.pOverlay, 'u_opacity'),
      tex: loc(this.pOverlay, 'u_tex'),
      yMap: loc(this.pOverlay, 'u_yMap'),
    }

    this.pBackdrop = linkProgram(gl, VS_FULL, FS_BACKDROP)
    this.uBackdrop = {
      vp: loc(this.pBackdrop, 'u_vp'),
      map: loc(this.pBackdrop, 'u_map'),
      rect: loc(this.pBackdrop, 'u_rect'),
      fade: loc(this.pBackdrop, 'u_fade'),
      opacity: loc(this.pBackdrop, 'u_opacity'),
      tint: loc(this.pBackdrop, 'u_tint'),
      cover: loc(this.pBackdrop, 'u_cover'),
      density: loc(this.pBackdrop, 'u_density'),
      tex: loc(this.pBackdrop, 'u_tex'),
    }

    this.pGlow = linkProgram(gl, VS_FULL, FS_GLOW)
    this.uGlow = {
      quad: loc(this.pGlow, 'u_quad'),
      rot: loc(this.pGlow, 'u_rot'),
      gain: loc(this.pGlow, 'u_gain'),
      tex: loc(this.pGlow, 'u_tex'),
    }

    this.pRect = linkProgram(gl, VS_FULL, FS_RECT)
    this.uRect = {
      vp: loc(this.pRect, 'u_vp'),
      map: loc(this.pRect, 'u_map'),
      rect: loc(this.pRect, 'u_rect'),
      opacity: loc(this.pRect, 'u_opacity'),
      tex: loc(this.pRect, 'u_tex'),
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
    gl.bufferData(gl.ARRAY_BUFFER, MAX_INST * 4 * 4, gl.DYNAMIC_DRAW)
    gl.enableVertexAttribArray(1)
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 16, 0)
    gl.vertexAttribDivisor(1, 1)
    gl.bindVertexArray(null)
    this.partVAO = partVAO
    this.cornerBuf = cornerBuf
    this.instBuf = instBuf
  }

  /** 加载贴图（平铺 + 粒子 + 云层 + 月亮/太阳光线/流星/光斑 + 雷暴云带与闪烁帧） */
  async load(): Promise<void> {
    const gl = this.gl
    const tileEntries = Object.entries(TILE_TEXTURES) as [
      TileTextureKey,
      { src: string; w: number; h: number },
    ][]
    const backdropEntries = Object.entries(BACKDROPS) as [
      BackdropKey,
      { src: string; w: number; h: number },
    ][]
    const cloudEntries = Object.entries(CLOUD_TEXTURES) as [
      CloudTextureKey,
      { src: string; w: number; h: number },
    ][]
    const spriteEntries = Object.entries(SPRITES) as [SpriteKey, SpriteMeta][]
    const glowEntries = Object.entries(GLOWS) as [
      GlowTextureKey,
      { src: string; w: number; h: number },
    ][]
    const clamp = [gl.CLAMP_TO_EDGE, gl.CLAMP_TO_EDGE] as const
    const [
      tileList,
      moonPhases,
      rays,
      meteor,
      flare,
      bolt,
      rainbow,
      scatteredFlash,
      spriteList,
      cloudList,
      backdropList,
      glowList,
      flickerDayList,
      flickerNightList,
    ] = await Promise.all([
      Promise.all(tileEntries.map(([, meta]) => loadTexture(gl, meta.src))),
      Promise.all(MOON_PHASES.map((src) => loadTexture(gl, src, ...clamp))),
      loadTexture(gl, sunRaysSrc, ...clamp),
      loadTexture(gl, meteorSrc, ...clamp),
      loadTexture(gl, lensFlareSrc, ...clamp),
      loadTexture(gl, boltSrc, ...clamp),
      loadTexture(gl, rainbowSrc, ...clamp),
      loadTexture(gl, scatteredFlashSrc, ...clamp),
      Promise.all(spriteEntries.map(([, meta]) => loadTexture(gl, meta.src, ...clamp))),
      Promise.all(
        cloudEntries.map(([, meta]) => loadTexture(gl, meta.src, gl.REPEAT, gl.CLAMP_TO_EDGE)),
      ),
      Promise.all(backdropEntries.map(([, meta]) => loadTexture(gl, meta.src))),
      Promise.all(glowEntries.map(([, meta]) => loadTexture(gl, meta.src, ...clamp))),
      Promise.all(FLICKERS.day.map((src) => loadTexture(gl, src, ...clamp))),
      Promise.all(FLICKERS.night.map((src) => loadTexture(gl, src, ...clamp))),
    ])
    const allTiles = [
      ...tileList,
      ...moonPhases,
      rays,
      meteor,
      flare,
      bolt,
      rainbow,
      scatteredFlash,
    ]
    const allMisc = [
      ...spriteList,
      ...cloudList,
      ...backdropList,
      ...glowList,
      ...flickerDayList,
      ...flickerNightList,
    ]
    if (this.destroyed) {
      for (const t of [...allTiles, ...allMisc]) gl.deleteTexture(t)
      return
    }
    const tiles = {} as Record<TileTextureKey, WebGLTexture>
    tileEntries.forEach(([key], i) => {
      tiles[key] = tileList[i]!
    })
    const of = {} as Record<SpriteKey, WebGLTexture>
    spriteEntries.forEach(([key], i) => {
      of[key] = spriteList[i]!
    })
    const clouds = {} as Record<CloudTextureKey, WebGLTexture>
    cloudEntries.forEach(([key], i) => {
      clouds[key] = cloudList[i]!
    })
    const backdrops = {} as Record<BackdropKey, WebGLTexture>
    backdropEntries.forEach(([key], i) => {
      backdrops[key] = backdropList[i]!
    })
    const glows = {} as Record<GlowTextureKey, WebGLTexture>
    glowEntries.forEach(([key], i) => {
      glows[key] = glowList[i]!
    })
    this.tex = {
      tiles,
      moonPhases,
      rays,
      meteor,
      flare,
      bolt,
      rainbow,
      scatteredFlash,
      glows,
      backdrops,
      flickers: { day: flickerDayList, night: flickerNightList },
      of,
      clouds,
    }
    this.loaded = true
  }

  /**
   * 固定基准缩放：横纵都不随视口变化，视口只决定露出多少内容。
   * 横向：宽屏向右延伸；窄屏保持 640 画布居中裁切。
   * 纵向：围绕设计画布中线。变高时上下都多露出，变矮时上下都裁掉。
   * 顶边停在云层顶（CLOUD_TOP），再变高只继续向下露出。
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
    this.viewTop = Math.max(CLOUD_TOP, DH / 2 - this.vhd / 2)
    this.oy = -this.viewTop * this.scale
    this.updateSpan()

    // 拖拽结束后重置一次：新露出的区域直接填满稳态密度
    if (this.loaded && !this.destroyed) {
      if (this.resizeTimer !== null) clearTimeout(this.resizeTimer)
      this.resizeTimer = setTimeout(() => {
        this.resizeTimer = null
        if (!this.destroyed) this.resetCondition(this.curKey, this.curTod)
      }, 120)
    }
  }

  setCondition(k: SceneKey, tod: TimeOfDay): void {
    if (this.destroyed) return
    // 时间每秒在走，视图会重建。场景和昼夜没变时不能重开模拟，否则云会每秒跳回起点。
    if (this.curKey === k && this.curTod === tod && this.pools.length > 0) return
    this.resetCondition(k, tod)
  }

  /** 运行时设置云量（0..1）；传 null 恢复用条件默认云量 */
  setCloudCover(v: number | null): void {
    this.coverOverride = v === null ? null : clamp01(v)
  }

  /** 运行时调整云层位置：dy 为设计单位偏移，负值向上（云更高）、正值向下（云更低） */
  setCloudShift(dy: number): void {
    this.cloudShift = Math.min(600, Math.max(-600, dy))
  }

  /** 手动预览不改变自动触发的倒计时。 */
  triggerMeteor(): void {
    if (!this.loaded || this.destroyed) return
    this.spawnMeteor('manual')
  }

  private spawnMeteor(source: 'manual' | 'auto'): void {
    const dir = Math.random() < 0.5 ? -1 : 1
    const speed = Math.min(520 + Math.random() * 220, this.vwd * 0.5, this.vhd * 0.7)
    // 手动预览靠左，避开右侧开发面板。
    const x = source === 'manual' ? (dir > 0 ? 0.04 : 0.4) + Math.random() * 0.12 : 0.25 + Math.random() * 0.5
    const life = 0.85 + Math.random() * 0.35
    this.meteors.push({
      x,
      y: this.viewTop + (0.05 + Math.random() * 0.2) * this.vhd,
      vx: dir * speed * 0.85,
      vy: speed,
      age: 0,
      life,
    })
    if (source === 'auto') this.meteorTimer = life + this.nextMeteorGap()
  }

  /**
   * 运行时气象参数（对应和风 API 返回字段的手动模拟）：
   * 风速/风向 → 粒子横向漂移 + 云层漂移；气温/湿度/AQI/日出日落 → 大气色罩与天体位置；
   * pop/precip → 降水强度；月相 → 月亮贴图与亮度；时间 + 月升月落 → 月亮可见性与轨迹。
   */
  setParams(p: Partial<WeatherParams>): void {
    this.params = { ...this.params, ...p }
    this.deriveRuntime()
  }

  /** 由当前 params + 场景 + 昼夜派生渲染量（飞行中不会每帧重算） */
  private deriveRuntime(): void {
    const pr = this.params
    const [dx, dy] = windScreenVector(pr.wind360)
    const ws = Math.min(Math.max(pr.windSpeed, 0), 80)
    this.windVx = dx * ws * 10
    this.windVy = dy * ws * 5
    this.cloudWind = dx * ws * 2.5

    // 降水强度 = 天气码降水量百分比（相对场景基准）× 运行时 pop / precip
    if (isPrecipScene(this.curKey)) {
      const ref = PRECIP_REF_PCT[this.curKey] ?? 50
      const codeMul =
        pr.precipPct != null ? Math.min(2.4, Math.max(0.08, pr.precipPct / ref)) : 1
      const popFactor = 0.35 + 0.65 * clamp01(pr.pop / 100)
      const precipFactor = 1 + Math.min(Math.max(pr.precip, 0), 20) * 0.04
      const intensity = codeMul * popFactor * precipFactor
      this.precipMul = Math.min(2.4, intensity)
      this.alphaMul = 0.55 + 0.45 * Math.min(1, intensity)
      this.tileMul = 0.3 + 0.7 * Math.min(2, intensity)
    } else {
      this.precipMul = 1
      this.alphaMul = 1
      this.tileMul = 1
    }

    const night = this.curTod === 'night'
    const veils: { color: [number, number, number]; amount: number }[] = []

    // 空气质量：AQI 越高霾越重，首要污染物决定色相
    const aqiAmt = aqiVeilAmount(pr.aqi)
    if (aqiAmt > 0) {
      const src = POLLUTANT_VEIL_RGB[pr.pollutant ?? ''] ?? [0.6, 0.56, 0.5]
      const rgb: [number, number, number] = night
        ? [src[0]! * 0.38, src[1]! * 0.38, src[2]! * 0.4]
        : [src[0]!, src[1]!, src[2]!]
      veils.push({ color: rgb, amount: aqiAmt * (night ? 0.78 : 1) })
    }

    // 湿度：高湿起雾/水汽
    if (pr.humidity > 55) {
      const amt = ((pr.humidity - 55) / 45) * 0.14
      veils.push({
        color: night ? [0.3, 0.34, 0.42] : [0.85, 0.9, 0.94],
        amount: clamp01(amt),
      })
    }

    // 气温：≥28℃ 暖色热浪感，≤2℃ 冷色冰感
    if (pr.temp >= 28) {
      const amt = Math.min(0.09, ((pr.temp - 28) / 20) * 0.09)
      veils.push({
        color: night ? [0.22, 0.14, 0.08] : [1.0, 0.58, 0.26],
        amount: clamp01(amt),
      })
    } else if (pr.temp <= 2) {
      const amt = Math.min(0.1, ((2 - pr.temp) / 22) * 0.1)
      veils.push({
        color: night ? [0.2, 0.28, 0.44] : [0.64, 0.78, 1.0],
        amount: clamp01(amt),
      })
    }

    // 日出日落：低太阳高度角染暖（黄金时刻）
    if (!night) {
      const { elev } = this.sunArc()
      if (elev < 0.35) {
        const g = 1 - elev / 0.35
        veils.push({ color: [1.0, 0.52, 0.28], amount: g * g * 0.14 })
      }
    }

    this.runtimeVeils = veils
    this.sunDim = Math.max(0.22, 1 - aqiAmt * 1.3)
    this.starDim = Math.max(0.1, 1 - aqiAmt * 1.8)
    this.moonDim = Math.max(0.2, 1 - aqiAmt * 1.4)

    // 月亮：月升月落窗口 + 轨迹进度 + 月相/照明度
    const rise = pr.moonrise
    let set = pr.moonset
    if (set <= rise) set += 24
    let t = pr.time
    if (t < rise) t += 24
    this.moonUp = t >= rise && t <= set
    this.moonU = this.moonUp ? clamp01((t - rise) / Math.max(set - rise, 1e-3)) : 0.5
    this.moonPhaseIdx = moonPhaseIndex(pr.moonPhase)
    this.moonIllum =
      pr.moonIllumination != null
        ? clamp01(pr.moonIllumination / 100)
        : moonIlluminationOf(pr.moonPhase)
  }

  /** 当前时刻在日出-日落弧上的位置（u 0..1，elev 0 地平线 / 1 正午最高） */
  private sunArc(): { u: number; elev: number } {
    const pr = this.params
    const span = Math.max(pr.sunset - pr.sunrise, 0.5)
    const u = clamp01((pr.time - pr.sunrise) / span)
    return { u, elev: Math.sin(Math.PI * u) }
  }

  /** 设计坐标 y → 屏幕归一化 y（0 = 视口顶）。 */
  private screenY(designY: number): number {
    return (designY - this.viewTop) / Math.max(this.vhd, 1)
  }

  /** 日月保持设计尺寸，不随窗口高度缩放。横屏限制直径，避免月落时被裁掉。 */
  private bodyRadius(radius: number, minPx: number): number {
    const refH = DH * this.scale
    return Math.min(0.055 * this.cssW, Math.max(minPx, radius * refH)) / refH
  }

  /** 太阳位置/亮度/色温随时间沿弧线变化 */
  private effectiveSun(): {
    x: number
    y: number
    radius: number
    color: [number, number, number]
    intensity: number
  } | null {
    const s = this.cond.sky.sun
    if (!s) return null
    const { u, elev } = this.sunArc()
    const base = hex2rgb(s.color ?? '#fff2cc')
    const warm = clamp01((0.45 - elev) / 0.45) * 0.8
    return {
      x: Math.min(0.94, Math.max(0.06, s.x + (u - 0.5) * 0.5)),
      y: s.y + (1 - elev) * 0.26,
      radius: this.bodyRadius(s.radius ?? 0.032, 10),
      color: [
        base[0] + (1.0 - base[0]) * warm,
        base[1] + (0.61 - base[1]) * warm,
        base[2] + (0.35 - base[2]) * warm,
      ],
      intensity: (s.intensity ?? 1) * this.sunDim * (0.45 + 0.55 * elev),
    }
  }

  /** 月亮有效位置/亮度：月升月落窗口 + 月相照明度 + AQI 消光 */
  private effectiveMoon(): {
    x: number
    y: number
    radius: number
    intensity: number
  } | null {
    const m = this.cond.sky.moon
    if (!m || !this.moonUp || this.moonPhaseIdx === 0) return null
    const illumF = clamp01(this.moonIllum / 0.05)
    if (illumF <= 0.01) return null
    const elev = Math.sin(Math.PI * this.moonU)
    return {
      x: Math.min(0.94, Math.max(0.06, m.x + (this.moonU - 0.5) * 0.5)),
      y: m.y + (1 - elev) * 0.26,
      radius: this.bodyRadius(m.radius ?? 0.026, 15),
      intensity: (m.intensity ?? 1) * this.moonDim * (0.35 + 0.65 * elev) * illumF,
    }
  }

  /** 把场景自带的雾/霾色罩与运行时色罩（AQI/湿度/气温/霞光）合成一个 */
  private composeVeil(base?: { color: string; amount: number }): {
    rgb: [number, number, number]
    amount: number
  } {
    let rgb: [number, number, number] = base ? hex2rgb(base.color) : [0, 0, 0]
    let amount = clamp01(base?.amount ?? 0)
    for (const v of this.runtimeVeils) {
      const a = clamp01(v.amount)
      if (a <= 0.0005) continue
      const out = amount + a * (1 - amount)
      if (out <= 1e-5) continue
      rgb = [
        (rgb[0] * amount + v.color[0] * a * (1 - amount)) / out,
        (rgb[1] * amount + v.color[1] * a * (1 - amount)) / out,
        (rgb[2] * amount + v.color[2] * a * (1 - amount)) / out,
      ]
      amount = out
    }
    return { rgb, amount }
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
      for (const t of Object.values(this.tex.tiles)) gl.deleteTexture(t)
      for (const t of this.tex.moonPhases) gl.deleteTexture(t)
      gl.deleteTexture(this.tex.rays)
      gl.deleteTexture(this.tex.meteor)
      gl.deleteTexture(this.tex.flare)
      gl.deleteTexture(this.tex.bolt)
      gl.deleteTexture(this.tex.rainbow)
      gl.deleteTexture(this.tex.scatteredFlash)
      for (const t of Object.values(this.tex.glows)) gl.deleteTexture(t)
      for (const t of Object.values(this.tex.backdrops)) gl.deleteTexture(t)
      for (const t of [...this.tex.flickers.day, ...this.tex.flickers.night]) gl.deleteTexture(t)
      for (const t of Object.values(this.tex.of)) gl.deleteTexture(t)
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
    gl.deleteProgram(this.pOverlay)
    gl.deleteProgram(this.pBackdrop)
    gl.deleteProgram(this.pGlow)
    gl.deleteProgram(this.pRect)
    gl.getExtension('WEBGL_lose_context')?.loseContext()
  }

  private updateSpan(): void {
    const em = this.cond.emitter
    const rightMargin = em.x0 + em.width - DW
    const right = Math.max(DW, this.ww) + rightMargin
    this.spanLeft = em.x0
    this.spanWidth = right - this.spanLeft
    this.birthScale = this.spanWidth / Math.max(em.width, 1)
  }

  private resetCondition(k: SceneKey, tod: TimeOfDay): void {
    this.curKey = k
    this.curTod = tod
    this.cond = SCENES[k][tod]
    const cells = this.cond.emitter.cells
    this.pools = cells.map(() => [])
    this.acc = cells.map(() => 0)
    this.cellSprites = cells.map((c) => c.sprite ?? 'rain')
    this.batches.clear()
    this.simT = 0
    this.flash = 0
    this.flickerT = 0
    this.bolts = []
    this.scatterFlashes = []
    this.meteors.length = 0
    this.meteorTimer = Infinity // 预热期间不生成流星
    this.cloudDrift = 0
    this.buildStars()
    this.deriveRuntime()
    const l = this.cond.lightning
    this.flashTimer = l ? (l.minGap ?? 3) * (0.4 + Math.random() * 0.6) : 0
    this.updateSpan()
    // 预热到稳态（对应 caml 里 beginTime=-100/-30 的作用）
    const steps = Math.round((this.cond.emitter.prewarm || 2) * 60)
    for (let i = 0; i < steps; i++) this.step(1 / 60)
    this.cloudDrift = 0
    this.flash = 0
    this.flickerT = 0
    this.bolts = []
    this.scatterFlashes = []
    this.meteorTimer = this.nextMeteorGap()
  }

  /** 生成夜空星星精灵（Star-Frames 8 帧闪烁）：固定铺在设计画布上半部分，数量随视口宽度增长 */
  private buildStars(): void {
    const n = Math.min(MAX_STARS, Math.round(175 * clamp01(this.vwd / DW) + 30))
    this.starCount = n
    for (let i = 0; i < n; i++) {
      const o = i * 4
      this.starBase[o] = Math.random() * this.vwd - this.ox / this.scale
      this.starBase[o + 1] = Math.random() * DH * 0.92
      this.starBase[o + 2] = 0.45 + Math.pow(Math.random(), 2) * 1.15
      this.starBase[o + 3] = 0.28 + Math.random() * 0.52
    }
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

  private getBatch(key: SpriteKey): { data: Float32Array; count: number } {
    let b = this.batches.get(key)
    if (!b) {
      b = { data: new Float32Array(MAX_INST * 4), count: 0 }
      this.batches.set(key, b)
    }
    return b
  }

  private updateLightning(dt: number): void {
    const l = this.cond.lightning
    if (!l) {
      this.flash = 0
      return
    }
    this.flashTimer -= dt
    if (this.flashTimer <= 0) {
      const min = l.minGap ?? 3
      const max = l.maxGap ?? 8
      this.flash = 1
      this.flashTimer = min + Math.random() * Math.max(0.1, max - min)
      this.flickerT = 0
      const f = this.cond.flicker
      if (f) this.flickerCx = clamp01(f.cx + (Math.random() - 0.5) * 0.26)
      const bolt = l.bolt ?? 0
      if (bolt > 0) {
        const n = 1 + (Math.random() < 0.45 ? 1 : 0)
        this.bolts = []
        for (let i = 0; i < n; i++) {
          this.bolts.push({
            x: 0.14 + Math.random() * 0.72,
            y: this.viewTop + (0.12 + Math.random() * 0.34) * this.vhd,
            size: 0.05 + Math.random() * 0.045,
          })
        }
      }
      const scatter = l.scatter ?? 0
      if (scatter > 0) {
        const n = 2 + Math.floor(Math.random() * 2)
        this.scatterFlashes = []
        for (let i = 0; i < n; i++) {
          this.scatterFlashes.push({
            x: 0.1 + Math.random() * 0.8,
            y: this.viewTop + (0.06 + Math.random() * 0.2) * this.vhd,
            size: 0.1 + Math.random() * 0.12,
          })
        }
      }
    }
    this.flash = Math.max(0, this.flash - dt * 6.2)
    if (this.flash > 0) this.flickerT += dt
  }

  private nextMeteorGap(): number {
    const spec = this.cond.sky.meteor
    if (!spec) return Infinity
    const min = spec.minGap ?? 5
    return min + Math.random() * ((spec.maxGap ?? 12) - min)
  }

  private updateMeteors(dt: number): void {
    for (let i = this.meteors.length - 1; i >= 0; i--) {
      const m = this.meteors[i]!
      m.age += dt
      m.x += (m.vx * dt) / this.vwd
      m.y += m.vy * dt
      if (m.age >= m.life) this.meteors.splice(i, 1)
    }
    this.meteorTimer -= dt
    if (this.meteorTimer <= 0) this.spawnMeteor('auto')
  }

  private step(dt: number): number {
    const em = this.cond.emitter
    const cells = em.cells
    const ts = em.timeScale || 1
    const dts = dt * ts
    this.simT += dts
    this.cloudDrift += this.cloudWind * dts
    this.updateLightning(dts)
    this.updateMeteors(dt)
    for (const b of this.batches.values()) b.count = 0
    const waveAx = em.wave ? em.wave.force * Math.sin(2 * Math.PI * em.wave.frequency * this.simT) : 0
    let n = 0
    if (!cells.length) return 0

    for (let ci = 0; ci < cells.length; ci++) {
      const c = cells[ci]!
      const pool = this.pools[ci]!
      let a = this.acc[ci]! + c.birthRate * em.birthMul * this.birthScale * dts * this.precipMul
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
      const sprite = this.cellSprites[ci] ?? 'rain'
      let j = 0
      for (let i = 0; i < pool.length; i++) {
        const p = pool[i]!
        p.vx += (xAcc + waveAx) * dts
        p.vy += yAcc * dts
        p.x += (p.vx + this.windVx) * dts
        p.y += (p.vy + this.windVy) * dts
        p.age += dts
        if (
          p.age > p.life ||
          p.y > this.viewTop + this.vhd + 160 ||
          p.x < this.spanLeft - 240 ||
          p.x > this.spanLeft + this.spanWidth + 240
        ) {
          continue
        }
        pool[j++] = p
        if (n < MAX_INST) {
          const b = this.getBatch(sprite)
          if (b.count < MAX_INST) {
            const o = b.count * 4
            b.data[o] = p.x
            b.data[o + 1] = p.y
            b.data[o + 2] = p.s
            b.data[o + 3] =
              p.a *
              this.alphaMul *
              (em.fade ? fadeAt(p.x, p.y, em.fade, this.ww, this.vhd) : 1)
            b.count++
            n++
          }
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

    const sky = this.cond.sky
    const flash = this.flash * (this.cond.lightning?.strength ?? 1)
    // 运行时气象参数（时间/日出日落/月相/月升月落/AQI 等）解析出的有效值
    const sunEff = this.effectiveSun()
    const moonEff = this.effectiveMoon()
    const veil = this.composeVeil(sky.veil)
    const starEff = clamp01(sky.stars ?? 0) * this.starDim

    // 1) 天空（渐变 + 日月及其光晕 + 星空 + 雾霾罩 + 闪电）
    {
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
      gl.uniform1f(this.uSky.aspect, this.vwd / DH)
      gl.uniform2f(this.uSky.yMap, this.viewTop / DH, this.vhd / DH)
      gl.uniform1f(this.uSky.time, this.simT)
      gl.uniform1f(this.uSky.star, starEff)
      gl.uniform4f(
        this.uSky.sun,
        sunEff?.x ?? 0,
        sunEff?.y ?? 0,
        sunEff?.radius ?? 0.032,
        sunEff?.intensity ?? 0,
      )
      gl.uniform3f(
        this.uSky.sunColor,
        sunEff?.color[0] ?? 1,
        sunEff?.color[1] ?? 0.95,
        sunEff?.color[2] ?? 0.8,
      )
      gl.uniform1f(this.uSky.rays, sky.rays ?? 0)
      gl.uniform4f(
        this.uSky.moon,
        moonEff?.x ?? 0,
        moonEff?.y ?? 0,
        moonEff?.radius ?? 0.026,
        moonEff?.intensity ?? 0,
      )
      gl.uniform1f(this.uSky.moonLight, (this.moonPhaseIdx < 14 ? 1 : -1) * (1 - this.moonIllum))
      gl.uniform1i(this.uSky.body, 0)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, moonEff ? tex.moonPhases[this.moonPhaseIdx]! : tex.rays)
      gl.uniform4f(this.uSky.veil, veil.rgb[0], veil.rgb[1], veil.rgb[2], veil.amount)
      gl.uniform1f(this.uSky.flash, flash)
      gl.bindVertexArray(null)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }

    gl.enable(gl.BLEND)
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)

    // 1.5) 背景辉光（Mica Background-Glow，整屏柔光）
    if (sky.bgGlow && sky.bgGlow.opacity > 0) {
      gl.useProgram(this.pOverlay)
      gl.uniform1i(this.uOverlay.tex, 0)
      gl.uniform1f(this.uOverlay.opacity, sky.bgGlow.opacity)
      gl.uniform2f(this.uOverlay.yMap, this.viewTop / DH, this.vhd / DH)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, tex.glows[sky.bgGlow.tex])
      gl.bindVertexArray(null)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }

    // 2) 镜头光斑（加色，跟随太阳位置）
    if (sky.flare && sky.flare > 0 && sunEff) {
      const wDesign = 0.92 * this.vwd
      const hDesign = (wDesign * 192) / 768
      this.drawGlow(
        tex.flare,
        sunEff.x,
        this.screenY(sunEff.y * DH),
        wDesign,
        hDesign,
        sky.flare * sunEff.intensity,
        0,
      )
    }

    // 3) 星星精灵（Star-Frames 8 帧闪烁，加色），靠近月面时淡出
    if (starEff > 0 && this.starCount > 0) {
      const mx = moonEff ? moonEff.x * this.vwd - this.ox / this.scale : 0
      const my = moonEff ? moonEff.y * DH : 0
      const mr = moonEff ? moonEff.radius * DH : 0
      for (let i = 0; i < this.starCount; i++) {
        const o = i * 4
        const visibility = mr > 0
          ? clamp01(Math.hypot(this.starBase[o]! - mx, this.starBase[o + 1]! - my) / mr - 1.1)
          : 1
        this.starBuf[o] = this.starBase[o]!
        this.starBuf[o + 1] = this.starBase[o + 1]!
        this.starBuf[o + 2] = this.starBase[o + 2]!
        this.starBuf[o + 3] = this.starBase[o + 3]! * starEff * visibility
      }
      this.drawSpriteBatch(
        tex.of.star,
        SPRITES.star,
        this.starBuf.subarray(0, this.starCount * 4),
        this.starCount,
        [0.86, 0.92, 1],
        true,
      )
    }

    // 3.8) 雷暴专用云带（铺在程序云之前）
    this.drawBackdrops()

    // 4) VFX 云层
    this.drawClouds(flash)

    // 4.1) 流星画在云层之上，厚云场景也能手动预览。
    for (const m of this.meteors) {
      const t = clamp01(m.age / m.life)
      const fade = Math.sin(Math.PI * t)
      const len = 240 * (0.85 + 0.15 * fade)
      const w = len * 0.055
      const rot = Math.atan2(-m.vx, m.vy)
      this.drawGlow(
        tex.meteor,
        m.x,
        this.screenY(m.y),
        w,
        len,
        fade * (sky.meteor?.strength ?? 0.85) * 1.15,
        rot,
      )
    }

    // 4.2) 彩虹（Mica Rainbow 拼接图，画在云层之后、降水之前；默认关闭，需显式开启开关）
    if (this.params.rainbow && sky.rainbow && sky.rainbow > 0) this.drawRainbow(sky.rainbow)

    // 4.5) 雷暴闪烁层 + 闪电光束 + 散云闪光（加色，盖在云层之上）
    if (this.cond.flicker && flash > 0.015) {
      const frames = tex.flickers[this.curTod]
      const f = this.cond.flicker
      const idx = Math.floor(this.flickerT * 18) % Math.min(f.frames, frames.length)
      const sizeDesign = f.size * DH
      this.drawGlow(
        frames[idx]!,
        this.flickerCx,
        this.screenY(f.cy * DH),
        sizeDesign,
        sizeDesign,
        flash * f.strength,
        0,
      )
    }
    if (flash > 0.2 && this.bolts.length) {
      const boltStrength = this.cond.lightning?.bolt ?? 0
      if (boltStrength > 0) {
        for (const b of this.bolts) {
          const s = b.size * DH
          this.drawGlow(tex.bolt, b.x, this.screenY(b.y), s * 0.85, s * 2.6, flash * boltStrength * 0.55, 0)
        }
      }
    }
    if (flash > 0.1 && this.scatterFlashes.length) {
      const scatterStrength = this.cond.lightning?.scatter ?? 0
      if (scatterStrength > 0) {
        for (const s of this.scatterFlashes) {
          const d = s.size * DH
          this.drawGlow(
            tex.scatteredFlash,
            s.x,
            this.screenY(s.y),
            d * 1.9,
            d * 1.25,
            flash * scatterStrength * 0.45,
            0,
          )
        }
      }
    }

    // 5) Tile 层：重复平铺 + 向下滚动（可叠加雨丝 / 雨滴 / 雪点多张贴图）
    if (this.cond.tiles.length) {
      gl.useProgram(this.pTile)
      gl.uniform2f(this.uTile.vp, this.cssW, this.cssH)
      gl.uniform3f(this.uTile.map, this.scale, this.ox, this.oy)
      gl.uniform1i(this.uTile.tex, 0)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindVertexArray(null)
      for (const t of this.cond.tiles) {
        gl.bindTexture(gl.TEXTURE_2D, tex.tiles[t.tex ?? 'rain'])
        gl.uniform1f(this.uTile.period, t.period)
        gl.uniform1f(this.uTile.scroll, (this.simT * t.speed) % t.period)
        gl.uniform1f(this.uTile.opacity, clamp01(t.opacity * this.tileMul))
        gl.drawArrays(gl.TRIANGLES, 0, 3)
      }
    }

    // 6) 粒子：按贴图分组绘制（雨夹雪等混合场景有多种粒子）
    if (nInst > 0) {
      const tint = hex2rgb(this.cond.particleTint ?? '#ffffff')
      for (const [key, batch] of this.batches) {
        if (batch.count <= 0) continue
        const sp = SPRITES[key]
        this.drawSpriteBatch(
          tex.of[key],
          sp,
          batch.data.subarray(0, batch.count * 4),
          batch.count,
          tint,
        )
      }
    }
  }

  /**
   * 画一个加色发光四边形（雷暴闪烁帧 / 闪电光束 / 镜头光斑 / 流星共用）。
   * cx、cy 为屏幕归一化坐标（y 0=顶）；wDesign、hDesign 为设计单位尺寸。
   */
  private drawGlow(
    texture: WebGLTexture,
    cx: number,
    cy: number,
    wDesign: number,
    hDesign: number,
    gain: number,
    rot: number,
  ): void {
    if (gain <= 0.001) return
    const gl = this.gl
    gl.useProgram(this.pGlow)
    gl.uniform4f(
      this.uGlow.quad,
      cx,
      cy,
      (wDesign * this.scale * 0.5) / this.cssW,
      (hDesign * this.scale * 0.5) / this.cssH,
    )
    // UV 已分别除以宽高，旋转时补回长宽比，避免细长的流星偏离飞行方向。
    const sin = Math.sin(rot)
    gl.uniform3f(this.uGlow.rot, Math.cos(rot), sin * hDesign / wDesign, sin * wDesign / hDesign)
    gl.uniform1f(this.uGlow.gain, gain)
    gl.uniform1i(this.uGlow.tex, 0)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.bindVertexArray(null)
    gl.blendFunc(gl.ONE, gl.ONE)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
  }

  /** Mica 云带：横向平铺，覆盖图与贴图一起漂移。 */
  private drawBackdrops(): void {
    const list = this.cond.backdrops
    const tex = this.tex
    if (!list || !list.length || !tex) return
    const cover = clamp01(this.coverOverride ?? this.cond.vfx.cover)
    if (cover <= 0.001) return
    const gl = this.gl
    gl.useProgram(this.pBackdrop)
    gl.uniform2f(this.uBackdrop.vp, this.cssW, this.cssH)
    gl.uniform3f(this.uBackdrop.map, this.scale, this.ox, this.oy)
    gl.uniform1i(this.uBackdrop.tex, 0)
    gl.uniform1f(this.uBackdrop.cover, cover)
    gl.uniform1i(this.uBackdrop.density, 1)
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, tex.clouds.field006)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindVertexArray(null)
    for (const b of list) {
      const offset = mod1((this.simT * b.speed + this.cloudDrift) / b.period)
      gl.uniform4f(this.uBackdrop.rect, b.top + this.cloudShift, b.height, b.period, offset)
      gl.uniform2f(this.uBackdrop.fade, b.fade?.top ?? 0.07, b.fade?.bottom ?? 0.32)
      gl.uniform1f(this.uBackdrop.opacity, b.opacity)
      const tint = b.tint ?? [1, 1, 1]
      gl.uniform3f(this.uBackdrop.tint, tint[0], tint[1], tint[2])
      gl.bindTexture(gl.TEXTURE_2D, tex.backdrops[b.tex])
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
  }

  /** 彩虹（640×323 拼接图）：居中铺在上方天空，宽度至少一个设计画布宽 */
  private drawRainbow(opacity: number): void {
    const tex = this.tex
    if (!tex) return
    const gl = this.gl
    const w = Math.max(DW, this.vwd * 0.95)
    const h = (w * 323) / 640
    const x = (this.vwd - w) / 2
    const y = 24
    gl.useProgram(this.pRect)
    gl.uniform2f(this.uRect.vp, this.cssW, this.cssH)
    gl.uniform3f(this.uRect.map, this.scale, this.ox, this.oy)
    gl.uniform4f(this.uRect.rect, x, y, w, h)
    gl.uniform1f(this.uRect.opacity, opacity)
    gl.uniform1i(this.uRect.tex, 0)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, tex.rainbow)
    gl.bindVertexArray(null)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  private drawSpriteBatch(
    texture: WebGLTexture,
    meta: SpriteMeta,
    data: Float32Array,
    count: number,
    tint: [number, number, number],
    additive = false,
  ): void {
    const gl = this.gl
    gl.useProgram(this.pPart)
    gl.uniform4f(this.uPart.xf, this.scale, this.ox, this.cssW, this.cssH)
    gl.uniform1f(this.uPart.oy, this.oy)
    gl.uniform2f(this.uPart.sprite, meta.w, meta.h)
    const cols = meta.cols ?? 1
    const rows = meta.rows ?? 1
    gl.uniform4f(this.uPart.sheet, cols, rows, meta.frames ?? cols * rows, meta.fps ?? 0)
    gl.uniform1f(this.uPart.time, this.simT)
    gl.uniform3f(this.uPart.tint, tint[0], tint[1], tint[2])
    gl.uniform1i(this.uPart.tex, 0)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.bindVertexArray(this.partVAO)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instBuf)
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, data)
    if (additive) gl.blendFunc(gl.SRC_ALPHA, gl.ONE)
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count)
    if (additive) gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
    gl.bindVertexArray(null)
  }

  /** VFX 云层：上半屏云场，按当前云量做阈值裁剪，图层叠加 */
  private drawClouds(flash: number): void {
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
      const offset = mod1(c.phase + (this.simT * c.speed + this.cloudDrift) / period)
      gl.useProgram(this.pCloud)
      gl.uniform2f(this.uCloud.vp, this.cssW, this.cssH)
      gl.uniform3f(this.uCloud.map, this.scale, this.ox, this.oy)
      gl.uniform4f(this.uCloud.layer, period, CLOUD_TOP + this.cloudShift, CLOUD_HEIGHT, offset)
      gl.uniform4f(this.uCloud.shape, eff, c.taper ?? 0.42, c.soft ?? 0.09, 0.06)
      gl.uniform3f(this.uCloud.shadow, sr, sg, sb)
      gl.uniform3f(this.uCloud.light, lr, lg, lb)
      gl.uniform1f(this.uCloud.opacity, c.opacity)
      gl.uniform1f(this.uCloud.flash, flash)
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
      tod: this.curTod,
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
