/**
 * 运行时气象参数（对应和风 API 字段，网页端可手动模拟）：
 * - 逐小时预报：windSpeed / wind360 / temp / humidity / pop / precip
 * - 实时空气质量：aqi / pollutant
 * - 日出日落：sunrise / sunset；时间 time（用于推昼夜与太阳位置）
 * - 月升月落和月相：moonrise / moonset / moonPhase / moonIllumination
 * 云量、天气场景、云高沿用已有独立参数（cover / code / cloudShift）。
 */
export interface WeatherParams {
  /** 风速 km/h（hourly.windSpeed） */
  windSpeed: number
  /** 风向角度 0..360°（hourly.wind360，气象风向=风的来向，0=北、90=东） */
  wind360: number
  /** 气温 ℃（hourly.temp） */
  temp: number
  /** 相对湿度 %（hourly.humidity） */
  humidity: number
  /** 降水概率 %（hourly.pop） */
  pop: number
  /** 降水量 mm（hourly.precip） */
  precip: number
  /** 实时空气质量 AQI 数值（indexes[].aqi）；null = 无数据不生效 */
  aqi: number | null
  /** 首要污染物代码（primaryPollutant.code：pm2p5 / pm10 / o3 / no2 / so2 / co） */
  pollutant: string | null
  /** 当前时刻（小时 0..24，可带小数） */
  time: number
  /** 日出时刻（小时 0..24） */
  sunrise: number
  /** 日落时刻（小时 0..24） */
  sunset: number
  /** 月升时刻（小时 0..24） */
  moonrise: number
  /** 月落时刻（小时 0..24；小于 moonrise 表示次日） */
  moonset: number
  /** 月相数值 0..1（moonPhase[].value：0=新月，0.5=满月） */
  moonPhase: number
  /** 月亮照明度 %（moonPhase[].illumination）；null 时由 moonPhase 推算 */
  moonIllumination: number | null
  /** 彩虹显示开关（默认关闭；仅多云/小雨/雨/雨夹雪白天场景具备彩虹条件） */
  rainbow: boolean
  /** 当前天气码对应的降水强度百分比 0..100（如大雨 30、暴雨 60、特大暴雨 90）；null = 非降水场景 */
  precipPct: number | null
}

/** 支持的天气场景（对应 Apple caml 场景族，白天/夜晚各一套参数） */
export type SceneKey =
  | 'clear'
  | 'partlyCloudy'
  | 'cloudy'
  | 'overcast'
  | 'drizzle'
  | 'rain'
  | 'heavyRain'
  | 'thunderstorm'
  | 'sleet'
  | 'snow'
  | 'heavySnow'
  | 'fog'
  | 'haze'
  | 'dust'
  | 'hot'
  | 'cold'

/** 白天 / 夜晚（不做连续日照过渡，只做两套形态） */
export type TimeOfDay = 'day' | 'night'

/** 粒子贴图键 */
export type SpriteKey = 'rain' | 'snow' | 'snowBig' | 'snowStreak' | 'hail' | 'debris' | 'star'

/** 粒子贴图元数据：w/h 为单帧自然尺寸（设计单位）；多帧用 cols/rows/frames/fps 描述序列帧 */
export interface SpriteMeta {
  src: string
  w: number
  h: number
  /** 序列帧列数（默认 1） */
  cols?: number
  /** 序列帧行数（默认 1） */
  rows?: number
  /** 帧数（默认 cols × rows） */
  frames?: number
  /** 播放帧率（默认 0 = 静态） */
  fps?: number
}

/** 平铺纹理键（雨纹用 caml 原版，雨滴/雪点来自 Mica Raindrop-Tile / Snow-Tile） */
export type TileTextureKey = 'rain' | 'drops' | 'snowtile'

/** Mica 整幅云带贴图键（雷暴散云 / 主云带 / 卷云 / 积云 / 阴云带 / 毛毛雨云带） */
export type BackdropKey =
  | 'stormScatteredDay'
  | 'stormScatteredNight'
  | 'stormDay'
  | 'stormNight'
  | 'cirrus1'
  | 'cirrus2'
  | 'cirrus3'
  | 'overcastBand'
  | 'drizzleBand'
  | 'cumulusStorm'
  | 'cumulusNeutral'

/** 背景辉光贴图键（Mica Background-Glow） */
export type GlowTextureKey = 'glowDay' | 'glowNight' | 'glowNightFlurries' | 'glowNightSnow'

/** 流星参数（晴朗夜晚偶发） */
export interface MeteorSpec {
  /** 两次流星之间的最短/最长间隔（秒） */
  minGap?: number
  maxGap?: number
  /** 强度 0..1，默认 0.85 */
  strength?: number
}

export interface SunSpec {
  /** 屏幕归一化位置（x 0..1 从左到右，y 0..1 从上到下） */
  x: number
  y: number
  /** 半径（按视口高度归一化），默认 0.032 */
  radius?: number
  /** 光色，默认暖白 */
  color?: string
  /** 强度 0..1.2，默认 1 */
  intensity?: number
}

export interface MoonSpec {
  /** 屏幕归一化位置 */
  x: number
  y: number
  /** 半径（按视口高度归一化），默认 0.045 */
  radius?: number
  /** 强度（月亮贴图透明度 + 光晕） */
  intensity?: number
}

export interface SkySpec {
  /** [位置 0(顶)..1(底), '#rrggbb']，最多 6 个 */
  stops: [number, string][]
  /** 顶部云隙天光强度 */
  glow: number
  /** 星空强度 0..1（夜间晴/少云） */
  stars?: number
  /** 雾/霾/沙尘的整屏色调覆盖 */
  veil?: { color: string; amount: number }
  /** 太阳（程序绘制圆盘 + 光晕） */
  sun?: SunSpec
  /** 月亮（贴图 moonPhase14 + 光晕） */
  moon?: MoonSpec
  /** 太阳光线叠加贴图（Hot-Sun-One）透明度，0 不显示 */
  rays?: number
  /** 镜头光斑叠加（Lens-Flare-Light）透明度，0 不显示；位置跟随太阳 */
  flare?: number
  /** 夜晚流星 */
  meteor?: MeteorSpec
  /** 背景辉光（Mica Background-Glow，整屏柔光，画在天空之后） */
  bgGlow?: { tex: GlowTextureKey; opacity: number }
  /** 彩虹透明度 0..1（Mica Rainbow 拼接图，画在云层之后） */
  rainbow?: number
}

export interface TileSpec {
  /** 贴图（默认 rain = 原版雨丝 tile） */
  tex?: TileTextureKey
  /** 平铺周期（设计单位） */
  period: number
  /** 向下滚动速度（设计单位 / 秒） */
  speed: number
  /** 叠加不透明度 */
  opacity: number
}

/**
 * 大幅云带背景（Mica Thunderstorm Main，1840×480 横向无缝）。
 * 铺在天空之后、程序云场之前，横向平铺并缓慢漂移。
 */
export interface BackdropSpec {
  tex: BackdropKey
  /** 顶部位置（设计单位，负值在上方） */
  top: number
  /** 显示高度（设计单位） */
  height: number
  /** 横向平铺周期（设计单位）= height × 贴图宽高比 */
  period: number
  /** 水平漂移速度（设计单位/秒） */
  speed: number
  opacity: number
  /** 贴图颜色倍率（默认 [1,1,1]；用于把 Mica 灰白云层调成夜色/风暴色） */
  tint?: [number, number, number]
  /** 纵向淡入/淡出区间：top 0..1 从透明到不透明，bottom 从该处开始淡出到 1（默认 0.07 / 0.32） */
  fade?: { top?: number; bottom?: number }
}

/**
 * 雷暴闪烁层（Mica Thunderstorm Day/Night Flicker 01–06）：
 * 闪电瞬间叠加在云层之上，随机取帧。
 */
export interface FlickerSpec {
  /** 帧数（day/night 各一套） */
  frames: number
  /** 峰值强度 */
  strength: number
  /** 闪光中心（屏幕归一化 x / y，y 0=顶） */
  cx: number
  cy: number
  /** 贴图显示边长（按视口高度倍率） */
  size: number
}

export interface KeyframesSpec {
  /** 一个关键帧周期的时长（秒） */
  dur: number
  /** 归一化时间点（非均匀） */
  kt: number[]
  /** 对应值 */
  val: number[]
}

export interface CellSpec {
  name: string
  /** 粒子贴图；不填默认 rain。雨夹雪/雪等混合场景给不同 cell 指定不同贴图 */
  sprite?: SpriteKey
  /** 单个 cell 的出生率（个 / 秒） */
  birthRate: number
  /** 寿命（秒，受 timeScale 影响） */
  lifetime: number
  velocity: number
  velocityRange: number
  scale: number
  scaleRange: number
  alpha: number
  alphaRange: number
  /** 纵向加速度（设计单位 / s²） */
  yAcc?: number
  /** 恒定横向加速度；有 kf 时忽略 */
  xAcc?: number
  /** 发射角范围（弧度，绕竖直方向 ±emitRange） */
  emitRange?: number
  /** 周期性横向加速度关键帧 */
  kf?: KeyframesSpec
}

export interface FadeSpec {
  /** 衰减半径（设计单位） */
  falloff: number
  /** 三段线性值 [距离 0, 距离 falloff/2, 距离 falloff] */
  values: [number, number, number]
}

export interface WaveSpec {
  force: number
  frequency: number
}

export interface EmitterSpec {
  /** 基准画布(640 宽)下的发射线起点 */
  x0: number
  /** 基准画布(640 宽)下的发射线宽度 */
  width: number
  /** 发射线 y（设计坐标，y-down，负值在顶部上方） */
  y: number
  /** 整个发射器层的出生率乘数 */
  birthMul: number
  /** 时间缩放（layer speed） */
  timeScale: number
  /** 预热秒数：模拟 caml beginTime=-100/-30 的“开局已稳态” */
  prewarm: number
  wave?: WaveSpec
  cells: CellSpec[]
  fade: FadeSpec | null
}

/** 闪电闪烁参数 */
export interface LightningSpec {
  /** 两次闪电之间的最短/最长间隔（秒） */
  minGap?: number
  maxGap?: number
  /** 闪光强度倍率，默认 1 */
  strength?: number
  /** 闪电光束（Bolt-and-Halo）强度，0 不显示，默认 0 */
  bolt?: number
  /** 远处散云闪光（Scattered-Flash）强度，0 不显示，默认 0 */
  scatter?: number
}

/** 一种天气场景在某个昼夜形态下的全部渲染参数 */
export interface WeatherVariant {
  sky: SkySpec
  /** VFX 背景层（Decoded KTX 云层，绘制在天空与降水之间） */
  vfx: VfxSpec
  tiles: TileSpec[]
  emitter: EmitterSpec
  /** 粒子整体染色，默认白色 */
  particleTint?: string
  /** 雷暴闪光（有则随机触发） */
  lightning?: LightningSpec
  /** Mica 雷暴云带背景（按数组顺序从后往前叠：先散云再主云带） */
  backdrops?: BackdropSpec[]
  /** Mica 雷暴闪烁层 */
  flicker?: FlickerSpec
}

export interface SceneSpec {
  key: SceneKey
  /** 中文名 */
  label: string
  /** 英文副标题 */
  sub: string
  day: WeatherVariant
  night: WeatherVariant
}

/** 已派生的云场贴图键：R = 覆盖密度（0..1 均匀分布），G = 云体明暗 */
export type CloudTextureKey = 'field001' | 'field002' | 'field003' | 'field004' | 'field005' | 'field006'

/**
 * 云层（全宽云场）：横向无缝平铺；覆盖密度按「云量」阈值裁剪出云形，
 * 纵向只占视口上方，越往下越薄（taper），没有云的地方完全透明露出天空。
 * 所有云层共用同一套纵向几何（conditions.ts 的 CLOUD_TOP / CLOUD_HEIGHT），
 * 层与层的区别只在贴图、相位、速度、透明度、配色和纵向衰减。
 */
export interface CloudFieldSpec {
  tex: CloudTextureKey
  /** 水平初始相位 0..1（占一个平铺周期的比例） */
  phase: number
  /** 水平漂移速度（设计单位/秒，正向右） */
  speed: number
  opacity: number
  /** 云体暗部颜色 */
  shadow: string
  /** 云体亮部颜色 */
  light: string
  /** 纵向衰减起点（占层高比例，默认 0.42）：从这往下云逐渐变薄，到层底完全消失 */
  taper?: number
  /** 云量阈值羽化宽度（密度单位，默认 0.09）：越大云边越柔 */
  soft?: number
  /** 该层云量权重（默认 1；小于 1 更稀、大于 1 更满，让各层不是同一份云量） */
  weight?: number
}

export interface VfxSpec {
  /** 默认云量 0..1（0 = 无云，1 = 满天），运行时可通过 setCloudCover 覆盖 */
  cover: number
  clouds: CloudFieldSpec[]
}

export interface FrameStats {
  key: SceneKey
  tod: TimeOfDay
  cells: number
  /** VFX 云层数量 */
  clouds: number
  /** 当前云量 0..1 */
  cover: number
  /** 云层纵向偏移（设计单位；负值向上、正值向下） */
  cloudShift: number
  /** 视口在设计单位下的宽高 */
  viewW: number
  viewH: number
  /** 固定缩放：CSS px / 设计单位 */
  scale: number
  /** 发射线相对基准宽度的拉伸倍数（= 总出生率倍数） */
  birthScale: number
  instances: number
  fps: number
  time: number
  tile: {
    period: number
    speed: number
    opacity: number
    scroll: number
  } | null
}
