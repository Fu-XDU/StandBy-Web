import type {
  BackdropSpec,
  CellSpec,
  CloudFieldSpec,
  CloudTextureKey,
  EmitterSpec,
  FlickerSpec,
  GlowTextureKey,
  KeyframesSpec,
  LightningSpec,
  SceneKey,
  SceneSpec,
  SkySpec,
  TileSpec,
  TileTextureKey,
  TimeOfDay,
  WeatherVariant,
} from './types'

/** caml 设计画布（caml 原坐标 y-up → 本项目统一转成 y-down 左上原点） */
export const DW = 640
export const DH = 1136

/**
 * 固定基准缩放：1 设计单位 = 0.8 CSS px（设计画布 → 512×909 CSS px）。
 * 横纵都不随视口缩放，窗口大小只决定“露出多少内容”。
 */
export const BASE_SCALE = 0.8

/**
 * 云层统一纵向几何（设计单位）：所有场景、所有云层共用同一基准位置。
 * 横向平铺周期 = CLOUD_HEIGHT × 贴图宽高比（2:1）= 1920。
 * 「云高」滑杆在此基础上整体平移（cloudShift）。
 */
export const CLOUD_TOP = -500
export const CLOUD_HEIGHT = 960

export const SCENE_KEYS: SceneKey[] = [
  'clear',
  'partlyCloudy',
  'cloudy',
  'overcast',
  'drizzle',
  'rain',
  'heavyRain',
  'thunderstorm',
  'sleet',
  'snow',
  'heavySnow',
  'fog',
  'haze',
  'dust',
  'hot',
  'cold',
]

export const TIME_OF_DAY_KEYS: TimeOfDay[] = ['day', 'night']

const KF = (dur: number, kt: number[], val: number[]): KeyframesSpec => ({ dur, kt, val })

// ─────────────────────────────────────────────────────────────
// 构造辅助：把场景拆成「天空 / 云层 / 降水 / 附加层」四类参数
// ─────────────────────────────────────────────────────────────

const sky = (stops: [number, string][], glow: number, extra: Partial<SkySpec> = {}): SkySpec => ({
  stops,
  glow,
  ...extra,
})

const c = (
  tex: CloudTextureKey,
  phase: number,
  speed: number,
  opacity: number,
  shadow: string,
  light: string,
  weight: number,
  extra: Partial<CloudFieldSpec> = {},
): CloudFieldSpec => ({
  tex,
  phase,
  speed,
  opacity,
  shadow,
  light,
  weight,
  taper: 0.46,
  soft: 0.22,
  ...extra,
})

const emptyEmitter = (): EmitterSpec => ({
  x0: -10,
  width: 660,
  y: -30,
  birthMul: 1,
  timeScale: 1,
  prewarm: 0,
  cells: [],
  fade: null,
})

/** 雨：caml rain_day 的三档粒子；k = 强度倍率，speed = 下落速度倍率 */
function rainEmitter(k = 1, speed = 1): EmitterSpec {
  const cells: CellSpec[] = [
    {
      name: 'Rain Small',
      sprite: 'rain',
      birthRate: 250 * k,
      lifetime: 1.5,
      velocity: 1000 * speed,
      velocityRange: 400 * speed,
      scale: 0.35,
      scaleRange: 0.4,
      alpha: 0.2184,
      alphaRange: 0.5,
    },
    {
      name: 'Rain Med',
      sprite: 'rain',
      birthRate: 85 * k,
      lifetime: 1.0,
      velocity: 2000 * speed,
      velocityRange: 1000 * speed,
      scale: 0.9,
      scaleRange: 0.5,
      alpha: 0.2997,
      alphaRange: 0.5,
    },
    {
      name: 'Rain Large',
      sprite: 'rain',
      birthRate: 16 * k,
      lifetime: 1.0,
      velocity: 2400 * speed,
      velocityRange: 800 * speed,
      scale: 1.8,
      scaleRange: 0.3,
      alpha: 0.1463,
      alphaRange: 0.5,
    },
  ]
  return {
    x0: -10,
    width: 660,
    y: -30,
    birthMul: 2,
    timeScale: 1,
    prewarm: 2,
    cells,
    fade: { falloff: 1136, values: [0.65, 1, 0] },
  }
}

/** 大雨：caml heavyRain_day 的三档粒子 */
function heavyRainEmitter(k = 1): EmitterSpec {
  const cells: CellSpec[] = [
    {
      name: 'Rain Small',
      sprite: 'rain',
      birthRate: 800 * k,
      lifetime: 1.5,
      velocity: 1000,
      velocityRange: 400,
      scale: 0.25,
      scaleRange: 0.5,
      alpha: 0.1604,
      alphaRange: 0.5,
    },
    {
      name: 'Rain Med',
      sprite: 'rain',
      birthRate: 100 * k,
      lifetime: 1.0,
      velocity: 2000,
      velocityRange: 800,
      scale: 1.2,
      scaleRange: 0.4,
      alpha: 0.09473,
      alphaRange: 0.5,
    },
    {
      name: 'Rain Large',
      sprite: 'rain',
      birthRate: 12 * k,
      lifetime: 1.0,
      velocity: 2400,
      velocityRange: 800,
      scale: 1.8,
      scaleRange: 0.3,
      alpha: 0.02952,
      alphaRange: 0.5,
    },
  ]
  return {
    x0: -10,
    width: 660,
    y: -10,
    birthMul: 2,
    timeScale: 1,
    prewarm: 2,
    cells,
    fade: null,
  }
}

/** 雪：caml snow_day 的四档粒子；k = 强度倍率，speed = 下落速度倍率 */
function snowEmitter(k = 1, speed = 1): EmitterSpec {
  const cells: CellSpec[] = [
    {
      name: 'med',
      sprite: 'snow',
      birthRate: 200 * k,
      lifetime: 6,
      velocity: 200 * speed,
      velocityRange: 100 * speed,
      scale: 0.5,
      scaleRange: 0.45,
      alpha: 0.5,
      alphaRange: 0.5,
      yAcc: 50,
      emitRange: 0.2617993950844,
      kf: KF(
        66.377278217988,
        [0, 0.07532698137425, 0.1506539627485, 0.2259809441228, 0.301307925497, 1],
        [0, 50, 0, -50, 0, 0],
      ),
    },
    {
      name: 'large',
      sprite: 'snowBig',
      birthRate: 30 * k,
      lifetime: 4,
      velocity: 300 * speed,
      velocityRange: 200 * speed,
      scale: 1.1,
      scaleRange: 0.6,
      alpha: 0.6637,
      alphaRange: 0.25,
      yAcc: 50,
      xAcc: -32.743749022484,
      emitRange: 0.2617993950844,
      kf: KF(
        20.808067893326,
        [0, 0.2402914112753, 0.4805828225506, 0.720874233826, 0.9611656451013, 1],
        [0, 50, 0, -50, 0, 0],
      ),
    },
    {
      name: 'XL',
      sprite: 'snowBig',
      birthRate: 8 * k,
      lifetime: 4,
      velocity: 350 * speed,
      velocityRange: 200 * speed,
      scale: 1.4,
      scaleRange: 0.6,
      alpha: 0.6637,
      alphaRange: 0.25,
      yAcc: 50,
      xAcc: 28.330326080322,
      emitRange: 0.2617993950844,
    },
    {
      name: 'XXL',
      sprite: 'snowBig',
      birthRate: 6 * k,
      lifetime: 4,
      velocity: 400 * speed,
      velocityRange: 200 * speed,
      scale: 2.0,
      scaleRange: 0.8,
      alpha: 0.4488,
      alphaRange: 0.25,
      yAcc: 50,
      xAcc: 28.330326080322,
      emitRange: 0.2617993950844,
    },
    {
      name: 'Blown',
      sprite: 'snowStreak',
      birthRate: 9 * k,
      lifetime: 3.4,
      velocity: 480 * speed,
      velocityRange: 180 * speed,
      scale: 0.95,
      scaleRange: 0.4,
      alpha: 0.22,
      alphaRange: 0.35,
      emitRange: 0.3,
      xAcc: 40,
    },
  ]
  return {
    x0: -30,
    width: 700,
    y: -10,
    birthMul: 2,
    timeScale: 0.8,
    prewarm: 7,
    wave: { force: -50, frequency: 0.5 },
    cells,
    fade: null,
  }
}

/** 雨夹雪/冻雨：同一发射器里雨滴（drop）与雪花（snow）两种粒子混合 */
function sleetEmitter(k = 1): EmitterSpec {
  const cells: CellSpec[] = [
    {
      name: 'Sleet Rain',
      sprite: 'rain',
      birthRate: 120 * k,
      lifetime: 1.2,
      velocity: 1200,
      velocityRange: 500,
      scale: 0.4,
      scaleRange: 0.4,
      alpha: 0.18,
      alphaRange: 0.5,
    },
    {
      name: 'Sleet Rain Med',
      sprite: 'rain',
      birthRate: 30 * k,
      lifetime: 1.0,
      velocity: 1900,
      velocityRange: 700,
      scale: 0.9,
      scaleRange: 0.4,
      alpha: 0.2,
      alphaRange: 0.5,
    },
    {
      name: 'Sleet Snow',
      sprite: 'snow',
      birthRate: 160 * k,
      lifetime: 5.5,
      velocity: 220,
      velocityRange: 120,
      scale: 0.5,
      scaleRange: 0.45,
      alpha: 0.5,
      alphaRange: 0.5,
      yAcc: 40,
      xAcc: 20,
      emitRange: 0.2617993950844,
    },
    {
      name: 'Sleet Flake',
      sprite: 'snowBig',
      birthRate: 35 * k,
      lifetime: 4,
      velocity: 280,
      velocityRange: 160,
      scale: 1.0,
      scaleRange: 0.6,
      alpha: 0.55,
      alphaRange: 0.3,
      yAcc: 40,
      xAcc: -25,
      emitRange: 0.2617993950844,
    },
  ]
  return {
    x0: -20,
    width: 680,
    y: -10,
    birthMul: 2,
    timeScale: 1,
    prewarm: 4,
    cells,
    fade: null,
  }
}

/** 雷阵雨：大雨粒子 + 少量冰雹 */
function thunderEmitter(): EmitterSpec {
  const em = heavyRainEmitter(1.05)
  em.cells = [
    ...em.cells,
    {
      name: 'Hail',
      sprite: 'hail',
      birthRate: 4,
      lifetime: 1.1,
      velocity: 2100,
      velocityRange: 700,
      scale: 0.9,
      scaleRange: 0.5,
      alpha: 0.55,
      alphaRange: 0.35,
    },
  ]
  return em
}

/** 沙尘：细小的沙粒横向吹过（复用 snow 小点贴图 + 沙色染色） */
function dustEmitter(): EmitterSpec {
  return {
    x0: -40,
    width: 720,
    y: -40,
    birthMul: 2,
    timeScale: 1,
    prewarm: 2,
    cells: [
      {
        name: 'Dust A',
        sprite: 'snow',
        birthRate: 180,
        lifetime: 4,
        velocity: 380,
        velocityRange: 220,
        scale: 0.35,
        scaleRange: 0.3,
        alpha: 0.16,
        alphaRange: 0.5,
        emitRange: 1.25,
        xAcc: 60,
      },
      {
        name: 'Dust B',
        sprite: 'snow',
        birthRate: 90,
        lifetime: 3.2,
        velocity: 520,
        velocityRange: 260,
        scale: 0.6,
        scaleRange: 0.4,
        alpha: 0.12,
        alphaRange: 0.5,
        emitRange: 1.3,
        xAcc: 90,
      },
      {
        name: 'Debris',
        sprite: 'debris',
        birthRate: 14,
        lifetime: 5,
        velocity: 320,
        velocityRange: 180,
        scale: 0.55,
        scaleRange: 0.35,
        alpha: 0.3,
        alphaRange: 0.4,
        emitRange: 1.25,
        xAcc: 70,
      },
    ],
    fade: null,
  }
}

interface VariantOpts {
  tiles?: TileSpec[]
  tint?: string
  lightning?: LightningSpec
  backdrops?: BackdropSpec[]
  flicker?: FlickerSpec
}

const variant = (s: SkySpec, clouds: CloudFieldSpec[], emitter: EmitterSpec, opts: VariantOpts = {}): WeatherVariant => ({
  sky: s,
  vfx: { cover: 1, clouds },
  tiles: opts.tiles ?? [],
  emitter,
  particleTint: opts.tint,
  lightning: opts.lightning,
  backdrops: opts.backdrops,
  flicker: opts.flicker,
})

/** Mica 云带：period 由 height × 贴图宽高比得到，保证云不被横向拉伸 */
const bd = (
  tex: BackdropSpec['tex'],
  top: number,
  height: number,
  ratio: number,
  speed: number,
  opacity: number,
  extra: Partial<BackdropSpec> = {},
): BackdropSpec => ({
  tex,
  top,
  height,
  period: height * ratio,
  speed,
  opacity,
  ...extra,
})

/** 晴/少云白天的 Mica 卷云三层（Cirrus-One/Two/Three-Overlap）：顶部稀薄丝缕云 */
const cirrusBackdrops = (k = 1): BackdropSpec[] => [
  bd('cirrus1', -70, 300, 4, 4, 0.95 * k, { fade: { top: 0.02, bottom: 0.55 } }),
  bd('cirrus2', -20, 330, 4, 7, 0.85 * k, { fade: { top: 0.02, bottom: 0.5 } }),
  bd('cirrus3', -110, 270, 4, 3, 0.75 * k, { fade: { top: 0.02, bottom: 0.6 } }),
]

const tile = (tex: TileTextureKey, period: number, speed: number, opacity: number): TileSpec => ({
  tex,
  period,
  speed,
  opacity,
})
/** caml 原版雨丝 tile */
const rainTile = (opacity: number, speed = 625): TileSpec[] => [tile('rain', 375, speed, opacity)]
/** Mica Raindrop-Tile-Light：稀疏雨滴层 */
const dropsTile = (opacity: number, speed = 220): TileSpec => tile('drops', 300, speed, opacity)
/** Mica Snow-Tile-One：稀疏雪点层 */
const snowTile = (opacity: number, speed = 90): TileSpec => tile('snowtile', 320, speed, opacity)

// ─────────────────────────────────────────────────────────────
// 16 个天气场景 × day / night
// 参数来源：caml day/night 场景族的发射器/平铺参数 + VFX 云层材质；天空/染色为观感调参
// ─────────────────────────────────────────────────────────────

export const SCENES: Record<SceneKey, SceneSpec> = {
  clear: {
    key: 'clear',
    label: '晴',
    sub: 'Clear',
    day: variant(
      sky([[0, '#2b6bc2'], [0.42, '#5595dc'], [0.78, '#90bde7'], [1, '#bcd6ec']], 0.14, {
        sun: { x: 0.5, y: 0.11, radius: 0.013, color: '#fff4d2', intensity: 0.92 },
        rays: 0.2,
        flare: 0.055,
      }),
      [],
      emptyEmitter(),
      { backdrops: cirrusBackdrops(1) },
    ),
    night: variant(
      sky([[0, '#050914'], [0.5, '#0d1628'], [1, '#1b2a44']], 0.03, {
        stars: 1,
        moon: { x: 0.74, y: 0.16, radius: 0.05, intensity: 1 },
        meteor: { minGap: 5, maxGap: 11, strength: 0.9 },
      }),
      [],
      emptyEmitter(),
    ),
  },
  partlyCloudy: {
    key: 'partlyCloudy',
    label: '少云',
    sub: 'Partly Cloudy',
    day: variant(
      sky([[0, '#2e6fc6'], [0.46, '#5f9ce1'], [0.8, '#9ec6ec'], [1, '#c8def0']], 0.12, {
        sun: { x: 0.5, y: 0.12, radius: 0.015, color: '#fff3cc', intensity: 0.92 },
        rays: 0.17,
        flare: 0.04,
        rainbow: 0.2,
      }),
      [c('field004', 0.55, 14, 0.4, '#c5d4e4', '#ffffff', 0.22, { taper: 0.48, soft: 0.3 })],
      emptyEmitter(),
      { backdrops: cirrusBackdrops(1.15) },
    ),
    night: variant(
      sky([[0, '#070d1a'], [0.5, '#101b31'], [1, '#202f4a']], 0.03, {
        stars: 0.7,
        moon: { x: 0.75, y: 0.15, radius: 0.042, intensity: 0.9 },
      }),
      [
        c('field002', 0.12, 8, 0.78, '#1a2337', '#5b6985', 0.62, { taper: 0.5, soft: 0.22 }),
        c('field004', 0.55, 14, 0.45, '#1d2740', '#6e7c98', 0.4, { taper: 0.48, soft: 0.24 }),
      ],
      emptyEmitter(),
    ),
  },
  cloudy: {
    key: 'cloudy',
    label: '多云',
    sub: 'Cloudy',
    day: variant(
      sky([[0, '#5b7088'], [0.5, '#8498ae'], [1, '#b9c6d2']], 0.05, {
        sun: { x: 0.72, y: 0.14, radius: 0.03, color: '#fff4dc', intensity: 0.35 },
      }),
      [
        c('field003', 0.2, 8, 0.88, '#7d8ea1', '#dde5ec', 0.9, { taper: 0.5, soft: 0.22 }),
        c('field002', 0.58, 14, 0.7, '#94a4b5', '#e9eff5', 0.85, { taper: 0.52, soft: 0.24 }),
        c('field006', 0.84, 22, 0.55, '#8697aa', '#d5dee7', 0.7, { taper: 0.46, soft: 0.23 }),
      ],
      emptyEmitter(),
    ),
    night: variant(
      sky([[0, '#0a101b'], [0.5, '#172233'], [1, '#28364c']], 0.02, {
        stars: 0.15,
        moon: { x: 0.72, y: 0.14, radius: 0.035, intensity: 0.35 },
      }),
      [
        c('field003', 0.2, 8, 0.88, '#1a2334', '#55647b', 0.9, { taper: 0.5, soft: 0.22 }),
        c('field002', 0.58, 14, 0.7, '#1e283b', '#5f6d86', 0.85, { taper: 0.52, soft: 0.24 }),
        c('field006', 0.84, 22, 0.55, '#192234', '#4d5c73', 0.7, { taper: 0.46, soft: 0.23 }),
      ],
      emptyEmitter(),
    ),
  },
  overcast: {
    key: 'overcast',
    label: '阴',
    sub: 'Overcast',
    day: variant(
      sky([[0, '#4f5d6c'], [0.5, '#6f7d8d'], [1, '#98a4b0']], 0.02),
      [],
      emptyEmitter(),
      {
        backdrops: [
          bd('overcastBand', -150, 860, 3, 4, 0.95, {
            fade: { top: 0.05, bottom: 0.78 },
            tint: [0.64, 0.69, 0.76],
          }),
          bd('cumulusNeutral', -40, 620, 2, 10, 0.55, {
            fade: { top: 0.04, bottom: 0.6 },
            tint: [0.74, 0.79, 0.86],
          }),
        ],
      },
    ),
    night: variant(
      sky([[0, '#111824'], [0.5, '#1d2736'], [1, '#303c4d']], 0.01),
      [],
      emptyEmitter(),
      {
        backdrops: [
          bd('overcastBand', -150, 900, 3, 4, 0.95, {
            fade: { top: 0.05, bottom: 0.72 },
            tint: [0.44, 0.5, 0.62],
          }),
          bd('cumulusStorm', -40, 700, 2, 8, 0.85, {
            fade: { top: 0.04, bottom: 0.6 },
            tint: [0.48, 0.54, 0.66],
          }),
        ],
      },
    ),
  },
  drizzle: {
    key: 'drizzle',
    label: '毛毛雨',
    sub: 'Drizzle',
    day: variant(
      sky([[0, '#566a7e'], [0.4, '#70859a'], [1, '#a6b4c0']], 0.06, { rainbow: 0.42 }),
      [
        c('field003', 0.25, 8, 0.85, '#647689', '#c2ccd6', 0.9, { taper: 0.48, soft: 0.23 }),
        c('field006', 0.65, 16, 0.5, '#708295', '#cdd6de', 0.8, { taper: 0.44, soft: 0.24 }),
      ],
      rainEmitter(0.35, 0.85),
      { tiles: [...rainTile(0.02), dropsTile(0.42, 170)], tint: '#e6edf5' },
    ),    night: variant(
      sky([[0, '#111824'], [0.4, '#202a39'], [1, '#3a4657']], 0.02),
      [
        c('field003', 0.25, 8, 0.85, '#232d3d', '#5f6e83', 0.9, { taper: 0.48, soft: 0.23 }),
        c('field006', 0.65, 16, 0.5, '#263142', '#66758b', 0.8, { taper: 0.44, soft: 0.24 }),
      ],
      rainEmitter(0.35, 0.85),
      { tiles: [...rainTile(0.018), dropsTile(0.38, 170)], tint: '#b9c7dc' },
    ),
  },
  rain: {
    key: 'rain',
    label: '雨',
    sub: 'Rain',
    day: variant(
      sky([[0, '#4c5f74'], [0.38, '#647589'], [0.76, '#8896a4'], [1, '#9ea9b4']], 0.16, { rainbow: 0.38 }),
      [
        c('field003', 0.12, 7, 0.86, '#3a4d61', '#a2b5c7', 1, { taper: 0.46, soft: 0.22 }),
        c('field006', 0.55, 14, 0.55, '#42556a', '#b6c6d5', 0.92, { taper: 0.42, soft: 0.24 }),
      ],
      rainEmitter(1),
      { tiles: [...rainTile(0.04), dropsTile(0.5, 230)] },
    ),
    night: variant(
      sky([[0, '#101722'], [0.38, '#1e2837'], [0.76, '#334052'], [1, '#495568']], 0.04),
      [
        c('field003', 0.12, 7, 0.86, '#131a26', '#54637a', 1, { taper: 0.46, soft: 0.22 }),
        c('field006', 0.55, 14, 0.55, '#182131', '#617089', 0.92, { taper: 0.42, soft: 0.24 }),
      ],
      rainEmitter(1),
      { tiles: [...rainTile(0.035), dropsTile(0.46, 230)], tint: '#c3d0e4' },
    ),
  },
  heavyRain: {
    key: 'heavyRain',
    label: '大雨',
    sub: 'Heavy Rain',
    day: variant(
      sky([[0, '#2f3d4d'], [0.4, '#45576c'], [0.78, '#607386'], [1, '#7a8898']], 0.1),
      [
        c('field006', 0.3, 14, 0.95, '#1a2632', '#788b9e', 1, { taper: 0.5, soft: 0.22 }),
        c('field003', 0.72, 28, 0.72, '#243241', '#93a5b7', 0.95, { taper: 0.46, soft: 0.24 }),
      ],
      heavyRainEmitter(1),
      { tiles: [...rainTile(0.7182241678238 * 0.1199999973178, 375 / 0.4), dropsTile(0.68, 300)] },
    ),
    night: variant(
      sky([[0, '#080d15'], [0.4, '#151f2d'], [0.78, '#27354a'], [1, '#3a475b']], 0.03),
      [
        c('field006', 0.3, 14, 0.95, '#0a1019', '#3d4b60', 1, { taper: 0.5, soft: 0.22 }),
        c('field003', 0.72, 28, 0.72, '#101a28', '#48586e', 0.95, { taper: 0.46, soft: 0.24 }),
      ],
      heavyRainEmitter(1),
      { tiles: [...rainTile(0.08, 375 / 0.4), dropsTile(0.62, 300)], tint: '#b8c7dc' },
    ),
  },
  thunderstorm: {
    key: 'thunderstorm',
    label: '雷阵雨',
    sub: 'Thunderstorm',
    day: variant(
      sky([[0, '#1a202c'], [0.45, '#2f3a4c'], [1, '#596577']], 0.04),
      [
        c('field005', 0.18, 10, 0.96, '#111722', '#6c7a8f', 1, { taper: 0.52, soft: 0.24 }),
        c('field006', 0.62, 22, 0.85, '#18212f', '#8796a9', 0.95, { taper: 0.46, soft: 0.24 }),
      ],
      thunderEmitter(),
      {
        tiles: [...rainTile(0.075, 375 / 0.4), dropsTile(0.55, 280)],
        tint: '#cfd9ea',
        lightning: { minGap: 3.5, maxGap: 9, strength: 1, bolt: 0, scatter: 0.75 },
        backdrops: [
          {
            tex: 'stormScatteredDay',
            top: -160,
            height: 600,
            period: 1800,
            speed: 5,
            opacity: 0.88,
            fade: { top: 0.02, bottom: 0.9 },
          },
          { tex: 'stormDay', top: -30, height: 460, period: 1763, speed: 7, opacity: 0.95 },
        ],
        flicker: { frames: 6, strength: 0.45, cx: 0.5, cy: 0.26, size: 1.0 },
      },
    ),
    night: variant(
      sky([[0, '#04070d'], [0.45, '#0f1522'], [1, '#222a3c']], 0.01),
      [
        c('field005', 0.18, 10, 0.96, '#070b12', '#39465c', 1, { taper: 0.52, soft: 0.24 }),
        c('field006', 0.62, 22, 0.85, '#0c1220', '#4c5b74', 0.95, { taper: 0.46, soft: 0.24 }),
      ],
      thunderEmitter(),
      {
        tiles: [...rainTile(0.07, 375 / 0.4), dropsTile(0.5, 280)],
        tint: '#b4c3db',
        lightning: { minGap: 3, maxGap: 8, strength: 1.1, bolt: 0, scatter: 0.9 },
        backdrops: [
          {
            tex: 'stormScatteredNight',
            top: -160,
            height: 600,
            period: 1800,
            speed: 5,
            opacity: 0.85,
            fade: { top: 0.02, bottom: 0.9 },
          },
          { tex: 'stormNight', top: -30, height: 460, period: 1763, speed: 7, opacity: 0.95 },
        ],
        flicker: { frames: 6, strength: 0.52, cx: 0.5, cy: 0.26, size: 1.0 },
      },
    ),
  },
  sleet: {
    key: 'sleet',
    label: '雨夹雪',
    sub: 'Sleet',
    day: variant(
      sky([[0, '#4c5d70'], [0.5, '#768799'], [1, '#aebac5']], 0.07, { rainbow: 0.26 }),
      [
        c('field003', 0.22, 8, 0.9, '#5c6d80', '#c6d0da', 0.95, { taper: 0.48, soft: 0.23 }),
        c('field006', 0.66, 16, 0.6, '#6a7b8e', '#d2dbe3', 0.85, { taper: 0.44, soft: 0.24 }),
      ],
      sleetEmitter(1),
      { tiles: [...rainTile(0.025), dropsTile(0.32, 190), snowTile(0.34, 80)], tint: '#eef3fa' },
    ),
    night: variant(
      sky([[0, '#0f1622'], [0.5, '#212b3b'], [1, '#384456']], 0.02),
      [
        c('field003', 0.22, 8, 0.9, '#1c2537', '#5c6b81', 0.95, { taper: 0.48, soft: 0.23 }),
        c('field006', 0.66, 16, 0.6, '#202a3c', '#65748b', 0.85, { taper: 0.44, soft: 0.24 }),
      ],
      sleetEmitter(1),
      { tiles: [...rainTile(0.022), dropsTile(0.28, 190), snowTile(0.3, 80)], tint: '#d5dfee' },
    ),
  },
  snow: {
    key: 'snow',
    label: '雪',
    sub: 'Snow',
    day: variant(
      sky([[0, '#5d6c80'], [0.5, '#8190a3'], [1, '#adb9c7']], 0.06),
      [],
      snowEmitter(1),
      {
        tiles: [snowTile(0.55, 85)],
        backdrops: [
          bd('overcastBand', -150, 860, 3, 5, 0.88, {
            fade: { top: 0.05, bottom: 0.76 },
            tint: [0.76, 0.81, 0.88],
          }),
          bd('cumulusNeutral', -40, 620, 2, 11, 0.5, {
            fade: { top: 0.04, bottom: 0.6 },
            tint: [0.86, 0.9, 0.95],
          }),
        ],
      },
    ),
    night: variant(
      sky([[0, '#111827'], [0.5, '#1c2638'], [1, '#2b354b']], 0.02),
      [],
      snowEmitter(1),
      {
        tint: '#dfe7ff',
        tiles: [snowTile(0.5, 85)],
        backdrops: [
          bd('overcastBand', -150, 900, 3, 5, 0.92, {
            fade: { top: 0.05, bottom: 0.72 },
            tint: [0.42, 0.48, 0.6],
          }),
          bd('cumulusStorm', -40, 700, 2, 9, 0.82, {
            fade: { top: 0.04, bottom: 0.6 },
            tint: [0.46, 0.52, 0.65],
          }),
        ],
      },
    ),
  },
  heavySnow: {
    key: 'heavySnow',
    label: '大雪',
    sub: 'Heavy Snow',
    day: variant(
      sky([[0, '#4c5b6f'], [0.5, '#6f7e90'], [1, '#96a4b3']], 0.03),
      [],
      snowEmitter(1.7, 1.15),
      {
        tiles: [snowTile(0.72, 110)],
        backdrops: [
          bd('overcastBand', -150, 880, 3, 6, 0.94, {
            fade: { top: 0.05, bottom: 0.76 },
            tint: [0.62, 0.68, 0.76],
          }),
          bd('cumulusNeutral', -40, 640, 2, 12, 0.6, {
            fade: { top: 0.04, bottom: 0.6 },
            tint: [0.74, 0.79, 0.86],
          }),
        ],
      },
    ),
    night: variant(
      sky([[0, '#0d1423'], [0.5, '#172133'], [1, '#242f45']], 0.01),
      [],
      snowEmitter(1.7, 1.15),
      {
        tint: '#cdd8f0',
        tiles: [snowTile(0.68, 110)],
        backdrops: [
          bd('overcastBand', -150, 920, 3, 6, 0.95, {
            fade: { top: 0.05, bottom: 0.72 },
            tint: [0.36, 0.42, 0.54],
          }),
          bd('cumulusStorm', -40, 720, 2, 10, 0.88, {
            fade: { top: 0.04, bottom: 0.6 },
            tint: [0.4, 0.46, 0.6],
          }),
        ],
      },
    ),
  },
  fog: {
    key: 'fog',
    label: '雾',
    sub: 'Fog',
    day: variant(
      sky([[0, '#8e99a3'], [0.5, '#aab4bd'], [1, '#c7ced5']], 0, {
        veil: { color: '#c9d1d7', amount: 0.35 },
      }),
      [
        c('field002', 0.2, 4, 0.65, '#a5b0ba', '#d8dfe5', 0.95, { taper: 0.62, soft: 0.32 }),
        c('field003', 0.6, 7, 0.45, '#b2bcc5', '#e3e9ee', 0.9, { taper: 0.58, soft: 0.3 }),
      ],
      emptyEmitter(),
    ),
    night: variant(
      sky([[0, '#1a212b'], [0.5, '#2c343f'], [1, '#424b57']], 0, {
        veil: { color: '#3b434e', amount: 0.32 },
      }),
      [
        c('field002', 0.2, 4, 0.65, '#28303b', '#5a6573', 0.95, { taper: 0.62, soft: 0.32 }),
        c('field003', 0.6, 7, 0.45, '#2e3743', '#667282', 0.9, { taper: 0.58, soft: 0.3 }),
      ],
      emptyEmitter(),
    ),
  },
  haze: {
    key: 'haze',
    label: '霾',
    sub: 'Haze',
    day: variant(
      sky([[0, '#998a72'], [0.5, '#b6a586'], [1, '#cec0a1']], 0, {
        veil: { color: '#c4b28c', amount: 0.28 },
        sun: { x: 0.72, y: 0.2, radius: 0.028, color: '#ffe1a4', intensity: 0.5 },
      }),
      [
        c('field002', 0.25, 5, 0.55, '#9b8e77', '#d9ccb2', 0.85, { taper: 0.55, soft: 0.28 }),
        c('field004', 0.7, 9, 0.35, '#a39680', '#e1d6bd', 0.7, { taper: 0.52, soft: 0.28 }),
      ],
      emptyEmitter(),
    ),
    night: variant(
      sky([[0, '#1b1815'], [0.5, '#302a22'], [1, '#473e32']], 0, {
        veil: { color: '#483f32', amount: 0.26 },
        moon: { x: 0.72, y: 0.16, radius: 0.032, intensity: 0.35 },
      }),
      [
        c('field002', 0.25, 5, 0.55, '#2a241d', '#5b5142', 0.85, { taper: 0.55, soft: 0.28 }),
        c('field004', 0.7, 9, 0.35, '#2e2821', '#655b4b', 0.7, { taper: 0.52, soft: 0.28 }),
      ],
      emptyEmitter(),
    ),
  },
  dust: {
    key: 'dust',
    label: '沙尘',
    sub: 'Dust',
    day: variant(
      sky([[0, '#9a6f43'], [0.5, '#b98b58'], [1, '#d2af7e']], 0.02, {
        veil: { color: '#c79a5f', amount: 0.3 },
        sun: { x: 0.68, y: 0.22, radius: 0.03, color: '#ffd089', intensity: 0.6 },
      }),
      [
        c('field002', 0.3, 8, 0.6, '#8d6a44', '#dab98a', 0.85, { taper: 0.52, soft: 0.28 }),
        c('field004', 0.72, 14, 0.45, '#98734a', '#e1c497', 0.75, { taper: 0.5, soft: 0.28 }),
      ],
      dustEmitter(),
      { tint: '#d8b98a' },
    ),
    night: variant(
      sky([[0, '#261c12'], [0.5, '#3a2b1c'], [1, '#524027']], 0, {
        veil: { color: '#45341f', amount: 0.28 },
        moon: { x: 0.7, y: 0.17, radius: 0.03, intensity: 0.3 },
      }),
      [
        c('field002', 0.3, 8, 0.6, '#3a2c1d', '#6d5638', 0.85, { taper: 0.52, soft: 0.28 }),
        c('field004', 0.72, 14, 0.45, '#3f3020', '#786040', 0.75, { taper: 0.5, soft: 0.28 }),
      ],
      dustEmitter(),
      { tint: '#b99a6d' },
    ),
  },
  hot: {
    key: 'hot',
    label: '热',
    sub: 'Hot',
    day: variant(
      sky([[0, '#2e6ec5'], [0.42, '#66a0e2'], [0.78, '#e2cfa9'], [1, '#f5e4c4']], 0.12, {
        sun: { x: 0.5, y: 0.12, radius: 0.03, color: '#fff0b4', intensity: 0.85 },
        rays: 0.1,
        flare: 0.05,
      }),
      [c('field004', 0.15, 6, 0.35, '#d7d2c0', '#fffaf0', 0.2, { taper: 0.5, soft: 0.28 })],
      emptyEmitter(),
    ),
    night: variant(
      sky([[0, '#181326'], [0.5, '#2a1f34'], [1, '#4a3036']], 0.05, {
        stars: 0.75,
        moon: { x: 0.76, y: 0.15, radius: 0.045, intensity: 1 },
        meteor: { minGap: 7, maxGap: 14, strength: 0.7 },
      }),
      [c('field004', 0.15, 6, 0.3, '#241c2e', '#4a3d52', 0.14, { taper: 0.5, soft: 0.28 })],
      emptyEmitter(),
    ),
  },
  cold: {
    key: 'cold',
    label: '冷',
    sub: 'Cold',
    day: variant(
      sky([[0, '#7ea6d0'], [0.5, '#b3cce6'], [1, '#e4eef7']], 0.08, {
        sun: { x: 0.5, y: 0.17, radius: 0.028, color: '#f2f7ff', intensity: 0.75 },
        rays: 0.12,
      }),
      [c('field004', 0.45, 7, 0.5, '#cbdbea', '#ffffff', 0.35, { taper: 0.5, soft: 0.26 })],
      emptyEmitter(),
    ),
    night: variant(
      sky([[0, '#091120'], [0.5, '#142338'], [1, '#243a54']], 0.02, {
        stars: 1,
        moon: { x: 0.71, y: 0.18, radius: 0.045, intensity: 1 },
        meteor: { minGap: 6, maxGap: 12, strength: 0.85 },
      }),
      [c('field004', 0.45, 7, 0.35, '#172338', '#364a66', 0.2, { taper: 0.5, soft: 0.26 })],
      emptyEmitter(),
    ),
  },
}

/** 背景辉光默认分配：白天用 glowDay，夜晚用 glowNight；雪夜/雨夹雪夜用对应变体 */
const BG_GLOW_OPACITY: Partial<Record<SceneKey, [day: number, night: number]>> = {
  clear: [0.35, 0.1],
  partlyCloudy: [0.4, 0.12],
  cloudy: [0.5, 0.2],
  overcast: [0.55, 0.35],
  thunderstorm: [0.45, 0.6],
  heavyRain: [0.6, 0.75],
  snow: [0.7, 0.35],
  heavySnow: [0.7, 0.35],
  fog: [0.75, 0.8],
  haze: [0.75, 0.8],
  dust: [0.75, 0.8],
}
for (const key of SCENE_KEYS) {
  const pair = BG_GLOW_OPACITY[key]
  TIME_OF_DAY_KEYS.forEach((tod, i) => {
    const sky = SCENES[key][tod].sky
    if (sky.bgGlow) return
    let tex: GlowTextureKey = tod === 'day' ? 'glowDay' : 'glowNight'
    if (tod === 'night' && (key === 'snow' || key === 'heavySnow')) tex = 'glowNightFlurries'
    if (tod === 'night' && key === 'sleet') tex = 'glowNightSnow'
    sky.bgGlow = { tex, opacity: pair ? pair[i]! : tod === 'day' ? 0.85 : 0.9 }
  })
}

export function isSceneKey(v: string): v is SceneKey {
  return (SCENE_KEYS as string[]).includes(v)
}

export function isTimeOfDay(v: string): v is TimeOfDay {
  return v === 'day' || v === 'night'
}
