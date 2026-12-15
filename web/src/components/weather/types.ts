/** 支持的天气条件（对应 caml 文件：rain_day / heavyRain_day / snow_day） */
export type ConditionKey = 'rain' | 'heavyRain' | 'snow'

/** 粒子贴图键 */
export type SpriteKey = 'drop' | 'snow'

export interface SkySpec {
  /** [位置 0(顶)..1(底), '#rrggbb']，最多 6 个 */
  stops: [number, string][]
  /** 顶部云隙天光强度 */
  glow: number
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

export interface ConditionSpec {
  key: ConditionKey
  /** tab 上显示的名称 */
  label: string
  /** 卡片副标题 */
  sub: string
  sprite: SpriteKey
  sky: SkySpec
  /** VFX 背景层（Decoded KTX 云层，绘制在天空与 caml 降水之间） */
  vfx: VfxSpec
  tiles: TileSpec[]
  emitter: EmitterSpec
}

/** 已派生的云场贴图键：R = 覆盖密度（0..1 均匀分布），G = 云体明暗 */
export type CloudTextureKey = 'field001' | 'field003' | 'field006'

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
  key: ConditionKey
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
