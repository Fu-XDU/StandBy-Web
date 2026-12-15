import tileSrc from './assets/weather/tile.png'
import dropSrc from './assets/weather/drop.png'
import snowSrc from './assets/weather/snow.png'
import cloudField001Src from './assets/clouds/field-001.png'
import cloudField003Src from './assets/clouds/field-003.png'
import cloudField006Src from './assets/clouds/field-006.png'
import type { CloudTextureKey, SpriteKey } from './types'

export { tileSrc }

/** 粒子贴图：自然尺寸（设计单位）。HEIC 已转 PNG，浏览器只有 Safari 能直接解 HEIC */
export const SPRITES: Record<SpriteKey, { src: string; w: number; h: number }> = {
  drop: { src: dropSrc, w: 5, h: 50 }, // Raindrop.heic
  snow: { src: snowSrc, w: 5, h: 5 }, // Snow-Flake-Small.heic
}

/**
 * VFX 云场贴图：VFX/*.ktx 经 ASTC 解码（tools/ktx-decode/decode_ktx.py），
 * 再由 derive_clouds.py 裁出 Blanket 下半的浓密云体，导出 1024×512 瓦片：
 *   R = 覆盖密度（直方图均衡到 0..1 均匀分布，阈值化后云量 % = 面积占比）
 *   G = 云体明暗（5%~95% 拉伸 + gamma 1.9）
 * 运行时用 shadow/light 两色 mix(G) 染色、按云量阈值裁出 alpha。
 */
export const CLOUD_TEXTURES: Record<CloudTextureKey, { src: string; w: number; h: number }> = {
  field001: { src: cloudField001Src, w: 1024, h: 512 },
  field003: { src: cloudField003Src, w: 1024, h: 512 },
  field006: { src: cloudField006Src, w: 1024, h: 512 },
}
