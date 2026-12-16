import tileSrc from './assets/weather/tile.png'
import raindropsSrc from './assets/weather/raindrops.png'
import snowTileSrc from './assets/weather/snowtile.png'
import rainFramesSrc from './assets/weather/rain-frames.png'
import snowSrc from './assets/weather/snow.png'
import snowBigSrc from './assets/weather/snow-big.png'
import snowStreakSrc from './assets/weather/snow-streak.png'
import hailSrc from './assets/weather/hail.png'
import debrisSrc from './assets/weather/debris.png'
import starSrc from './assets/weather/star.png'
import sunRaysSrc from './assets/weather/sun-rays.png'
import meteorSrc from './assets/weather/meteor.png'
import lensFlareSrc from './assets/weather/lens-flare.png'
import boltSrc from './assets/weather/bolt.png'
import scatteredFlashSrc from './assets/weather/scattered-flash.png'
import rainbowSrc from './assets/weather/rainbow.png'
import stormDaySrc from './assets/weather/storm-day.png'
import stormNightSrc from './assets/weather/storm-night.png'
import stormScatteredDaySrc from './assets/weather/storm-scattered-day.png'
import stormScatteredNightSrc from './assets/weather/storm-scattered-night.png'
import cirrus1Src from './assets/weather/cirrus-1.png'
import cirrus2Src from './assets/weather/cirrus-2.png'
import cirrus3Src from './assets/weather/cirrus-3.png'
import overcastBandSrc from './assets/weather/overcast-band.png'
import drizzleBandSrc from './assets/weather/drizzle-band.png'
import cumulusStormSrc from './assets/weather/cumulus-storm.png'
import cumulusNeutralSrc from './assets/weather/cumulus-neutral.png'
import glowDaySrc from './assets/weather/glow-day.png'
import glowNightSrc from './assets/weather/glow-night.png'
import glowNightFlurriesSrc from './assets/weather/glow-night-flurries.png'
import glowNightSnowSrc from './assets/weather/glow-night-snow-showers.png'
import flickerDay01 from './assets/weather/flicker-day-01.png'
import flickerDay02 from './assets/weather/flicker-day-02.png'
import flickerDay03 from './assets/weather/flicker-day-03.png'
import flickerDay04 from './assets/weather/flicker-day-04.png'
import flickerDay05 from './assets/weather/flicker-day-05.png'
import flickerDay06 from './assets/weather/flicker-day-06.png'
import flickerNight01 from './assets/weather/flicker-night-01.png'
import flickerNight02 from './assets/weather/flicker-night-02.png'
import flickerNight03 from './assets/weather/flicker-night-03.png'
import flickerNight04 from './assets/weather/flicker-night-04.png'
import flickerNight05 from './assets/weather/flicker-night-05.png'
import flickerNight06 from './assets/weather/flicker-night-06.png'
import cloudField001Src from './assets/clouds/field-001.png'
import cloudField002Src from './assets/clouds/field-002.png'
import cloudField003Src from './assets/clouds/field-003.png'
import cloudField004Src from './assets/clouds/field-004.png'
import cloudField005Src from './assets/clouds/field-005.png'
import cloudField006Src from './assets/clouds/field-006.png'
import type {
  BackdropKey,
  CloudTextureKey,
  GlowTextureKey,
  SpriteKey,
  SpriteMeta,
  TileTextureKey,
} from './types'

export {
  tileSrc,
  sunRaysSrc,
  meteorSrc,
  lensFlareSrc,
  boltSrc,
  scatteredFlashSrc,
  rainbowSrc,
}

const moonPhaseModules = import.meta.glob('./assets/weather/moon-phase-*.png', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>

/** 月相贴图 28 张（Mica moonPhase0..27：0=新月，14=满月），按索引排序 */
export const MOON_PHASES: string[] = Object.keys(moonPhaseModules)
  .sort()
  .map((k) => moonPhaseModules[k]!)

/**
 * 粒子贴图：自然尺寸（设计单位）。HEIC 已转 PNG，浏览器只有 Safari 能直接解 HEIC。
 * 多帧序列帧：cols/rows 描述网格，fps>0 时运行时按每帧随机相位播放。
 */
export const SPRITES: Record<SpriteKey, SpriteMeta> = {
  // Sleet-Frames.heic：4 帧 92×320，雨滴下落拉长（4×1 网格）
  rain: { src: rainFramesSrc, w: 11.5, h: 40, cols: 4, rows: 1, frames: 4, fps: 14 },
  snow: { src: snowSrc, w: 5, h: 5 }, // Snow-Flake-Small.heic
  snowBig: { src: snowBigSrc, w: 7, h: 7 }, // Snow-Flake-Blowing.heic
  snowStreak: { src: snowStreakSrc, w: 4.5, h: 20 }, // Flake-Motion-Blurred.heic
  // Hail-Frames.heic：3×3 共 9 帧 50×50 冰雹形态
  hail: { src: hailSrc, w: 6, h: 6, cols: 3, rows: 3, frames: 9, fps: 10 },
  debris: { src: debrisSrc, w: 16, h: 16 }, // Debris-Leaves.heic
  // Star-Frames.heic：2×4 共 8 帧 8×8 星星闪烁
  star: { src: starSrc, w: 3, h: 3, cols: 2, rows: 4, frames: 8, fps: 4 },
}

/** 平铺层贴图：雨丝（caml rainTile）+ Mica Raindrop-Tile-Light / Snow-Tile-One */
export const TILE_TEXTURES: Record<TileTextureKey, { src: string; w: number; h: number }> = {
  rain: { src: tileSrc, w: 500, h: 500 },
  drops: { src: raindropsSrc, w: 500, h: 500 },
  snowtile: { src: snowTileSrc, w: 500, h: 500 },
}

/**
 * Mica 雷暴云带（横向无缝）：
 *   stormScattered* = Thunderstorm-Day-Scattered-Background（远处散云，768×256，夜景版调暗）
 *   storm*          = Thunderstorm Day/Night Main（主云带，1280×334）
 */
export const BACKDROPS: Record<BackdropKey, { src: string; w: number; h: number }> = {
  stormScatteredDay: { src: stormScatteredDaySrc, w: 768, h: 256 },
  stormScatteredNight: { src: stormScatteredNightSrc, w: 768, h: 256 },
  stormDay: { src: stormDaySrc, w: 1280, h: 334 },
  stormNight: { src: stormNightSrc, w: 1280, h: 334 },
  // Mica 卷云条（白/透明，1440×360）、阴云带（1152×384）、毛毛雨云带（768×480）、积云（1024×512）
  cirrus1: { src: cirrus1Src, w: 1440, h: 360 },
  cirrus2: { src: cirrus2Src, w: 1440, h: 360 },
  cirrus3: { src: cirrus3Src, w: 1440, h: 360 },
  overcastBand: { src: overcastBandSrc, w: 1152, h: 384 },
  drizzleBand: { src: drizzleBandSrc, w: 768, h: 480 },
  cumulusStorm: { src: cumulusStormSrc, w: 1024, h: 512 },
  cumulusNeutral: { src: cumulusNeutralSrc, w: 1024, h: 512 },
}

/** Mica 背景辉光（Background-Glow，整屏柔光） */
export const GLOWS: Record<GlowTextureKey, { src: string; w: number; h: number }> = {
  glowDay: { src: glowDaySrc, w: 320, h: 432 },
  glowNight: { src: glowNightSrc, w: 320, h: 489 },
  glowNightFlurries: { src: glowNightFlurriesSrc, w: 320, h: 448 },
  glowNightSnow: { src: glowNightSnowSrc, w: 320, h: 400 },
}

/** Mica 雷暴闪烁帧（day/night 各 6 帧，256×256） */
export const FLICKERS: Record<'day' | 'night', string[]> = {
  day: [flickerDay01, flickerDay02, flickerDay03, flickerDay04, flickerDay05, flickerDay06],
  night: [flickerNight01, flickerNight02, flickerNight03, flickerNight04, flickerNight05, flickerNight06],
}

/**
 * VFX 云场贴图：VFX/*.ktx 经 ASTC 解码（tools/ktx-decode/decode_ktx.py），
 * 再由 derive_clouds.py 裁出 Blanket 下半的浓密云体，导出 1024×512 瓦片：
 *   R = 覆盖密度（直方图均衡到 0..1 均匀分布，阈值化后云量 % = 面积占比）
 *   G = 云体明暗（5%~95% 拉伸 + gamma）
 * 运行时用 shadow/light 两色 mix(G) 染色、按云量阈值裁出 alpha。
 *
 * 云型来源：
 *   field001/003/006 = Stratus_Blanket（层云/雨云，低而厚）
 *   field002         = Altostratus_Blanket（高层云，均匀薄幕）
 *   field004         = Cirrus_Blanket（卷云，丝缕状）
 *   field005         = Cumulonimbus_BlanketS（积雨云，雷暴/厚阴天）
 */
export const CLOUD_TEXTURES: Record<CloudTextureKey, { src: string; w: number; h: number }> = {
  field001: { src: cloudField001Src, w: 1024, h: 512 },
  field002: { src: cloudField002Src, w: 1024, h: 512 },
  field003: { src: cloudField003Src, w: 1024, h: 512 },
  field004: { src: cloudField004Src, w: 1024, h: 512 },
  field005: { src: cloudField005Src, w: 1024, h: 512 },
  field006: { src: cloudField006Src, w: 1024, h: 512 },
}
