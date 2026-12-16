import tileSrc from './assets/weather/tile.png'
import raindropsSrc from './assets/weather/raindrops.png'
import snowTileSrc from './assets/weather/snowtile.png'
import dropSrc from './assets/weather/drop.png'
import snowSrc from './assets/weather/snow.png'
import hailSrc from './assets/weather/hail.png'
import debrisSrc from './assets/weather/debris.png'
import sunRaysSrc from './assets/weather/sun-rays.png'
import moonSrc from './assets/weather/moon.png'
import meteorSrc from './assets/weather/meteor.png'
import lensFlareSrc from './assets/weather/lens-flare.png'
import boltSrc from './assets/weather/bolt.png'
import stormDaySrc from './assets/weather/storm-day.png'
import stormNightSrc from './assets/weather/storm-night.png'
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
  SpriteKey,
  TileTextureKey,
} from './types'

export { tileSrc, sunRaysSrc, moonSrc, meteorSrc, lensFlareSrc, boltSrc }

/** 粒子贴图：自然尺寸（设计单位）。HEIC 已转 PNG，浏览器只有 Safari 能直接解 HEIC */
export const SPRITES: Record<SpriteKey, { src: string; w: number; h: number }> = {
  drop: { src: dropSrc, w: 5, h: 50 }, // Raindrop.heic
  snow: { src: snowSrc, w: 5, h: 5 }, // Snow-Flake-Small.heic
  hail: { src: hailSrc, w: 6, h: 6 }, // Hail-Frames.heic 单帧
  debris: { src: debrisSrc, w: 16, h: 16 }, // Debris-Leaves.heic
}

/** 平铺层贴图：雨丝（caml rainTile）+ Mica Raindrop-Tile-Light / Snow-Tile-One */
export const TILE_TEXTURES: Record<TileTextureKey, { src: string; w: number; h: number }> = {
  rain: { src: tileSrc, w: 500, h: 500 },
  drops: { src: raindropsSrc, w: 500, h: 500 },
  snowtile: { src: snowTileSrc, w: 500, h: 500 },
}

/** Mica 雷暴大幅云带（横向无缝，1840×480 源图缩放到 1280×334） */
export const BACKDROPS: Record<BackdropKey, { src: string; w: number; h: number }> = {
  stormDay: { src: stormDaySrc, w: 1280, h: 334 },
  stormNight: { src: stormNightSrc, w: 1280, h: 334 },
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
