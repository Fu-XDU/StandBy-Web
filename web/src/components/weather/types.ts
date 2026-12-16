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
export type SpriteKey = 'drop' | 'snow' | 'hail'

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
}

export interface TileSpec {
  /** 平铺周期（设计单位） */
  period: number
  /** 向下滚动速度（设计单位 / 秒） */
  speed: number
  /** 叠加不透明度 */
  opacity: number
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
  /** 粒子贴图；不填默认 drop。雨夹雪等混合场景给不同 cell 指定不同贴图 */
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
