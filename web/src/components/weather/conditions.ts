import type { ConditionKey, ConditionSpec, KeyframesSpec } from './types'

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
 * 层顶在视口上方 110（屏幕顶部落在层内 v≈0.11 → 不会露出顶部淡入段），
 * 层底 850（≈680 CSS px）；「云高」滑杆在此基础上整体平移（cloudShift）。
 * 横向平铺周期 = CLOUD_HEIGHT × 贴图宽高比（2:1）= 1920。
 */
export const CLOUD_TOP = -500
export const CLOUD_HEIGHT = 960

export const CONDITION_KEYS: ConditionKey[] = ['rain', 'heavyRain', 'snow']

const KF = (dur: number, kt: number[], val: number[]): KeyframesSpec => ({ dur, kt, val })

// 参数来源：caml-parse/rain_day@3x-812h.json 等解析结果
// y 坐标换算：web y = 1136 - caml y（caml 里 1166 → -30，1146 → -10）
// sky 渐变不在 caml 里：按 iOS 雨天观感手调，换参考图后可用 sample_sky.py 重标定
export const CONDITIONS: Record<ConditionKey, ConditionSpec> = {
  rain: {
    key: 'rain',
    label: 'rain_day',
    sub: 'Rain',
    sprite: 'drop',
    sky: {
      stops: [
        [0, '#4c5f74'],
        [0.38, '#647589'],
        [0.76, '#8896a4'],
        [1, '#9ea9b4'],
      ],
      glow: 0.16,
    },
    tiles: [{ period: 375, speed: 625, opacity: 0.04 }], // 375 / 0.6s，opacity 0.04
    // VFX 背景云层（真实解码素材；位置/速度/染色为初始调参）
    // VFX 云层：上半屏云场（云量 0..1 可调），越往下越薄；rain 白天偏亮
    // VFX 云层：上半屏云场（云量 0..1 可调），越往下越薄；白天偏亮
    vfx: {
      cover: 1,
      clouds: [
        // 底层大云团 + 上层细碎云，两层不同倍率/速度形成前后景
        { tex: 'field003', phase: 0.12, speed: 7, opacity: 0.86, shadow: '#3a4d61', light: '#a2b5c7', taper: 0.46, soft: 0.22 },
        { tex: 'field006', phase: 0.55, speed: 14, opacity: 0.55, shadow: '#42556a', light: '#b6c6d5', taper: 0.42, soft: 0.24, weight: 0.92 },
      ],
    },
    emitter: {
      x0: -10,
      width: 660,
      y: -30,
      birthMul: 2,
      timeScale: 1,
      prewarm: 2,
      cells: [
        {
          name: 'Rain Small',
          birthRate: 250,
          lifetime: 1.5,
          velocity: 1000,
          velocityRange: 400,
          scale: 0.35,
          scaleRange: 0.4,
          alpha: 0.2184,
          alphaRange: 0.5,
        },
        {
          name: 'Rain Med',
          birthRate: 85,
          lifetime: 1.0,
          velocity: 2000,
          velocityRange: 1000,
          scale: 0.9,
          scaleRange: 0.5,
          alpha: 0.2997,
          alphaRange: 0.5,
        },
        {
          name: 'Rain Large',
          birthRate: 16,
          lifetime: 1.0,
          velocity: 2400,
          velocityRange: 800,
          scale: 1.8,
          scaleRange: 0.3,
          alpha: 0.1463,
          alphaRange: 0.5,
        },
      ],
      fade: { falloff: 1136, values: [0.65, 1, 0] }, // valueOverDistance → color.alpha
    },
  },
  heavyRain: {
    key: 'heavyRain',
    label: 'heavyRain_day',
    sub: 'Heavy Rain',
    sprite: 'drop',
    sky: {
      stops: [
        [0, '#2f3d4d'],
        [0.4, '#45576c'],
        [0.78, '#607386'],
        [1, '#7a8898'],
      ],
      glow: 0.1,
    },
    tiles: [
      // 两层 opacity 相乘 ≈ 0.0862；0.4s 滚一格
      { period: 375, speed: 375 / 0.4, opacity: 0.7182241678238 * 0.1199999973178 },
    ],
    vfx: {
      cover: 1,
      clouds: [
        { tex: 'field006', phase: 0.3, speed: 14, opacity: 0.95, shadow: '#1a2632', light: '#788b9e', taper: 0.5, soft: 0.22 },
        { tex: 'field003', phase: 0.72, speed: 28, opacity: 0.72, shadow: '#243241', light: '#93a5b7', taper: 0.46, soft: 0.24, weight: 0.95 },
      ],
    },
    emitter: {
      x0: -10,
      width: 660,
      y: -10,
      birthMul: 2,
      timeScale: 1,
      prewarm: 2,
      cells: [
        {
          name: 'Rain Small',
          birthRate: 800,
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
          birthRate: 100,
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
          birthRate: 12,
          lifetime: 1.0,
          velocity: 2400,
          velocityRange: 800,
          scale: 1.8,
          scaleRange: 0.3,
          alpha: 0.02952,
          alphaRange: 0.5,
        },
      ],
      fade: null, // heavyRain 没有 valueOverDistance
    },
  },
  snow: {
    key: 'snow',
    label: 'snow_day',
    sub: 'Snow',
    sprite: 'snow',
    // 雪天夜空：深藏青天空 + 上方低对比厚重阴云（对齐 iOS 实拍截图色调）
    sky: {
      stops: [
        [0, '#161b2a'],
        [0.5, '#1b2133'],
        [1, '#232b41'],
      ],
      glow: 0.02,
    },
    tiles: [],
    vfx: {
      cover: 1,
      clouds: [
        // 三层全宽云场：不同贴图 / 倍率 / 速度叠加，夜色藏青低对比
        { tex: 'field006', phase: 0.0, speed: 7, opacity: 0.93, shadow: '#121725', light: '#475064', taper: 0.46, soft: 0.18 },
        { tex: 'field003', phase: 0.37, speed: 18, opacity: 0.55, shadow: '#131827', light: '#414a5e', taper: 0.42, soft: 0.19, weight: 0.95 },
        { tex: 'field001', phase: 0.71, speed: 30, opacity: 0.3, shadow: '#131827', light: '#3b4458', taper: 0.38, soft: 0.19, weight: 0.9 },
      ],
    },
    emitter: {
      x0: -30,
      width: 700,
      y: -10,
      birthMul: 2,
      timeScale: 0.8, // 发射器 layer speed 0.8
      prewarm: 7,
      wave: { force: -50, frequency: 0.5 }, // behavior "wave"（近似）
      cells: [
        {
          name: 'med',
          birthRate: 200,
          lifetime: 6,
          velocity: 200,
          velocityRange: 100,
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
          birthRate: 30,
          lifetime: 4,
          velocity: 300,
          velocityRange: 200,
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
          birthRate: 8,
          lifetime: 4,
          velocity: 350,
          velocityRange: 200,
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
          birthRate: 6,
          lifetime: 4,
          velocity: 400,
          velocityRange: 200,
          scale: 2.0,
          scaleRange: 0.8,
          alpha: 0.4488,
          alphaRange: 0.25,
          yAcc: 50,
          xAcc: 28.330326080322,
          emitRange: 0.2617993950844,
        },
      ],
      fade: null,
    },
  },
}

export function isConditionKey(v: string): v is ConditionKey {
  return (CONDITION_KEYS as string[]).includes(v)
}
