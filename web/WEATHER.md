# 天气背景模块（weather）上下文说明

> 供后续接手/审查的模型快速了解上下文。最后更新：2026-12-16，在 `4d328f0` 基础上调整日月，并统一为 300–304 云场（分支 `feature/weather`，**不要新建分支**）。

## 1. 模块目标与现状

在 StandBy-Web 中复刻 iOS / macOS 天气 App 的动态天气背景，作为第五种时钟样式（位于 World 之后）接入，注册入口在 `src/composables/useClockStyle.ts`。所有天气渲染代码集中在 `src/components/weather/`，自包含，不依赖外部 WebGL 库。

已具备的能力：

- 16 类天气场景（`clear / partlyCloudy / cloudy / overcast / drizzle / rain / heavyRain / thunderstorm / sleet / snow / heavySnow / fog / haze / dust / hot / cold`），每类有 day / night 两套完整渲染参数。
- 和风天气 54 个天气码 → 场景映射（`qweather.ts`），降水类天气码带降水强度百分比。
- 4 个和风 API 字段的手动模拟：逐小时预报（风/气温/湿度/降水）、实时空气质量（AQI/首要污染物）、日出日落、月升月落与月相。**尚未做真实网络请求**，全部由开发面板/URL 参数驱动。
- WebGL2 渲染：天空渐变、太阳圆盘/光晕/射线/镜头光斑、月亮 28 张月相贴图、星空与流星、300–304 同款双层程序云场、Mica 雷暴云带、雨丝/雨滴/雪点平铺层、粒子系统（雨/雪/冰雹/落叶/星点）、彩虹、雷暴闪电/闪烁/散云闪光、背景辉光。
- 开发模式（`import.meta.env.DEV`）下在天气时钟右上角有完整参数面板，并可切换场景与昼夜；非开发模式面板不渲染。

**分支/提交约定**：当前分支 `feature/weather`，不要新建分支；每完成一轮改动应 `npm run type-check && npm run build` 后用无头截图核对再提交。`origin/feature/weather` 目前停在 `dd381f0`，最新的 `4d328f0` 尚未 push。

提交历史（本模块相关）：

- `7740319` 开发面板补充云量/云高滑杆
- `8b0d646` 16 类场景 × day/night
- `7235651` Mica 雷暴云带/闪烁帧/雨雪纹理/镜头光斑/流星/落叶素材
- `716c162` 清理 WeatherDemo，接入彩虹/多帧粒子/星星/雷暴散云/背景辉光
- `cd382d8` 接入和风 API 参数手动模拟
- `dd381f0` 彩虹默认关闭并可开关，按天气码区分雨雪强度
- `4d328f0` 按 macOS 天气 App 观感优化天空/云层/星月/太阳（最新，未 push）

## 2. 目录与文件职责

```
src/components/weather/
├── WeatherClock.vue        # 时钟壳：背景层 + 信息层占位 +（DEV）开发面板
├── WeatherBackground.vue   # 背景层：把 WeatherView 交给 WeatherRenderer，管 resize / active
├── WeatherDevPanel.vue     # 开发面板：只改预览状态，不碰 WebGL
├── useWeatherPreview.ts    # 当前数据源：URL + 面板 → WeatherView，并 provide 给面板
├── view.ts                 # WeatherView：背景层和信息层共用的一份天气数据
├── WeatherRenderer.ts      # WebGL2 渲染器：资源、粒子、绘制。只吃场景和 WeatherParams
├── conditions.ts           # 场景数据表：16 场景 × day/night
├── types.ts                # 渲染类型（WeatherParams / SkySpec / …）
├── params.ts               # 运行时参数默认值、推导工具（昼夜、风向、AQI、月相）
├── qweather.ts             # 和风 54 天气码表：code → textZh/textEn/scene/coverPct/precipPct
├── shaders.ts              # 全部 GLSL
└── assets/
    ├── clouds/field-001..006.png
    └── weather/
```

页面分三层，后两层都只读 `WeatherView`：

1. `WeatherBackground` 画背景。
2. `WeatherClock` 里的 `.weather-info` 留给天气数据展示（气温、天气文案、日出等），不要写进渲染器。
3. `WeatherDevPanel` 只在开发模式出现。接入和风后，在 `WeatherClock` 里把 `preview.view` 换成接口映射出的 `WeatherView`；面板仍可在开发时覆盖这份视图。映射入口是 `buildWeatherView()`。

和风 HTTP 客户端在 `src/lib/qweather/`，和页面分开。`new QWeather({ host, key })` 后按命名空间调用：`geo.cityLookup`、`weather.hourly`、`weather.daily`、`minutely.precipitation`、`air.current`、`astronomy.sun`、`astronomy.moon`、`astronomy.solarElevation`。浏览器直接请求和风的 API Host。新增接口时写查询类型并用客户端的 `request` 发 GET，再挂到对应命名空间。

「设计画布 → 视口」约定：`conditions.ts` 的 `DW = 640`、`DH = 1136`。`BASE_SCALE = 0.8` 固定缩放，窗口大小只决定露出多少内容。纵向围绕设计画布中线，变高时上下一起露出、变矮时上下一起裁掉，顶边停在云层顶 `CLOUD_TOP`。

## 3. 渲染管线（WeatherRenderer.draw）

`load()` 并行加载所有贴图（`assets.ts` 的 `SPRITES / TILE_TEXTURES / BACKDROPS / GLOWS / FLICKERS / CLOUD_TEXTURES / MOON_PHASES` 与零散 import），`resize()` 设置画布与 `scale/vwd/vhd/ox/oy`，`setCondition(k, tod)` 切场景并重置粒子池、云漂移等状态。

每帧 `update` → `step`（粒子出生/位移/寿命、闪电、流星、云漂移 `cloudDrift += cloudWind * dt`）→ `draw`。绘制顺序（自底向上）：

1. **天空 `FS_SKY`**：竖向渐变、顶部 `glow`、日月与光晕、星空、整屏 veil、闪电闪白。日月共用一个纹理槽 `u_body`（现有场景昼夜互斥），位置由 `effectiveSun()` / `effectiveMoon()` 给出，`bodyRadius()` 约束横竖屏尺寸。
   - 日盘、近场光芒、`sun-rays.png` 和远场散射共用光心；低角度变暖变暗。
   - 月相贴图中央约一半宽度是月面，`MoonSpec.radius` 表示**实际月面半径**。暗面混入天色，冷晕随亮面偏移，星点避让月面。
2. **背景辉光 `FS_OVERLAY`**（Mica Background-Glow，~`sky.bgGlow`）。
3. **镜头光斑 `FS_GLOW`**（`lens-flare.png`，仅开启 `sky.flare` 的场景）。
4. **星星精灵**（`star` 8 帧闪烁）。
5. **云带 `drawBackdrops()`**（`FS_BACKDROP`）：`field006` 的密度通道随云带一起漂移，`cover` 决定局部显隐，满量时直接使用原图。云高、风、调色、上下渐隐仍有效。
6. **云量默认值**：天气码 `coverPct` 优先于 `vfx.cover`，面板或 URL 的 `cover=0..100` 可覆盖两者。晴 8%、少云 24%、晴间多云 42%、多云 66%、阴 94%，300–304 保持 100%。云量独立于降水强度 `precipPct`。
7. **稀疏云**：单层有效云量低于 46% 时用 mipmap 柔化密度峰值边缘，减少覆盖面积而不整层降低透明度。
8. **程序云场 `drawClouds()`**（`FS_CLOUD_FIELD`）：按云量阈值 `cover` 从 R 通道裁出云形，G 通道在 shadow/light 之间混色；`taper` 越往下越薄；同样受 `cloudShift`、`cloudDrift` 影响。
   - 云层上方绘制流星（`meteor.png`）。夜晚随机出现，间隔为晴 5–11 秒、热 7–14 秒、冷 6–12 秒。所有场景均可通过 `WeatherRenderer.triggerMeteor()` 手动触发一颗，不影响自动计时。
9. **彩虹 `FS_RECT`**（`rainbow.png` 拼接图）：仅当 `params.rainbow === true` 且 `sky.rainbow > 0`。
10. **雷暴闪烁/闪电光束/散云闪光**（`flicker-*`、`bolt`、`scattered-flash`）。
11. **平铺层 `FS_TILE`**：雨丝（`tile.png`）、雨滴（`raindrops.png`）、雪点（`snowtile.png`），滚动速度与不透明度受运行时 `tileMul` 影响。
12. **粒子**：按 `SpriteKey` 分组 instanced 绘制（`VS_PART/FS_PART`），每个粒子的 alpha 乘 `alphaMul`，位置叠加风漂移。

`onStats` 回调周期性向外发出 `FrameStats`（fps、粒子数、云层数、缩放等，见 `types.ts`）。

## 4. 场景数据系统（conditions.ts / types.ts）

`WeatherVariant` = `sky` + `vfx`（云量 cover 与程序云场 `clouds[]`）+ `tiles[]` + `emitter`（粒子发射器，含 cells）+ 可选 `particleTint / lightning / backdrops / flicker`。

`conditions.ts` 里的构造辅助：

- `sky(stops, glow, extra)`、`variant(sky, vfx, emitter, opts)`。`cloudProfile` 固定远近两层的形状、相位、速度与厚度，场景仅指定云量、远层明暗色和近层明暗色。
- 发射器模板：`rainEmitter(k, speed)`、`heavyRainEmitter(k)`、`snowEmitter(k, speed)`、`sleetEmitter(k)`、`thunderEmitter()`、`dustEmitter()`、`emptyEmitter()`。
- **云场模板**：`showerClouds`（300，field003 + field006）、`heavyClouds`（301，field006 + field003）、`thunderClouds`（302–304，field005 + field006）。仅雷暴额外绘制 Mica 散云和主云带。其余旧云图仍在素材目录，不再加载。
- 平铺辅助：`tile(tex, period, speed, opacity)`、`rainTile`、`dropsTile`、`snowTile`。
- 程序云场共用 `CLOUD_TOP = -500`、`CLOUD_HEIGHT = 960`，云高滑杆通过 `cloudShift` 整体平移。
- 文件末尾自动给没有 `sky.bgGlow` 的场景补背景辉光（`BG_GLOW_OPACITY` 按场景给 day/night 不透明度；雪夜用 `glowNightFlurries`、雨夹雪夜用 `glowNightSnow`）。

`BackdropSpec` 支持 `tint?: [r,g,b]`（默认 `[1,1,1]`）和 `fade?: { top?, bottom? }`（默认 0.07 / 0.32）。`FS_BACKDROP` 输出 `t.rgb * u_tint`，alpha 由贴图、覆盖区域、图层透明度和上下渐隐共同决定。

各场景当前形态（摘要，精确数值以 `conditions.ts` 为准）：

| 场景 | 白天 | 夜晚 |
| --- | --- | --- |
| clear | 蓝天渐变 `#2264ba→#bcd6ec`，日盘 radius 0.021、rays 0.16，稀疏阵雨云场 | 星空 stars 0.8 + 月亮 + 流星 + 稀疏云 |
| partlyCloudy | 蓝天、日盘 radius 0.021、rays 0.12，rainbow 0.2，阵雨云场 | 星星 + 月亮 + 蓝灰色云 |
| cloudy | 浅蓝灰天空，阵雨云场，无直射日盘 | 同族夜色、月亮和星点 |
| overcast | 强阵雨云场（灰蓝调） | 同族夜色，夜空 `#111824→#303c4d` |
| drizzle / rain / heavyRain / thunderstorm | 程序云场 + 雨丝 tile + 发射器（雷暴另有闪电/bolt/散云/flicker/雷暴云带） | 同结构夜色调 |
| sleet | 程序云 + 雨夹雪发射器 | 同结构夜色调 |
| snow | 阵雨云场（冷白调）+ 雪粒子/雪点 | 同族夜色调 |
| heavySnow | 强阵雨云场（更厚更暗）+ 雪粒子/雪点 | 同族夜色，夜空 `#0d1423→#242f45` |
| fog / haze / dust / hot / cold | 色罩/粒子为主 | 同族夜色调 |

`sky.rainbow` 目前只给 `partlyCloudy`(day 0.2)、`drizzle`(day 0.42)、`rain`(day 0.38)、`sleet`(day 0.26)；且必须 `params.rainbow === true` 才绘制，默认关闭。

## 5. 和风 API 字段 → 运行时效果

`WeatherParams` 定义在 `types.ts`，默认值在 `params.ts` 的 `DEFAULT_WEATHER_PARAMS`（设计为「默认值下画面与未接入参数前完全一致」：无风、20℃、湿度 50%、pop 100、precip 0、AQI 30、12:00、日出 6/日落 18、月升 18/月落 6、满月 0.5、彩虹关、precipPct null）。

| API 字段 | 参数 | 效果（`WeatherRenderer.deriveRuntime()` 等） |
| --- | --- | --- |
| `hourly[].windSpeed` / `wind360` | `windSpeed` km/h、`wind360` 气象来向角度 | `windScreenVector(wind360)` 得到屏幕「风吹向」`[-sin, cos]`；粒子漂移 `windVx = dx*ws*10`、`windVy = dy*ws*5`；云层漂移 `cloudWind = dx*ws*2.5` 累加到 `cloudDrift`，使云场/云带随风移动且改风速不跳变 |
| `hourly[].temp` | `temp` ℃ | ≥28℃ 叠暖色罩（最高 0.09），≤2℃ 叠冷色罩（最高 0.1） |
| `hourly[].humidity` | `humidity` % | >55% 叠水汽雾色罩，线性到 100% 时 0.14 |
| `hourly[].pop` / `precip` | `pop` %、`precip` mm | 只对降水场景缩放：`popFactor = 0.35 + 0.65*pop/100`，`precipFactor = 1 + min(precip,20)*0.04` |
| `indexes[].aqi` / `primaryPollutant.code` | `aqi`、`pollutant` | `aqiVeilAmount`（≤50 为 0，逐级到 500 时约 0.65）与 `POLLUTANT_VEIL_RGB` 决定霾色罩；同时压低太阳 `sunDim`、星星 `starDim`、月亮 `moonDim` |
| 日出日落 | `sunrise` / `sunset` | `sunArc()` 计算太阳弧线进度与高度角；`effectiveSun()` 让太阳沿弧线移动（x 偏移 ±0.25，y 随高度角下沉 0.26）、低角度变暖、强度随高度角衰减；低角度（elev<0.35）叠暖色霞光；`weatherTodFor` 由 `time/sunrise/sunset` 推导 day/night |
| 月升月落 / 月相 | `time`、`moonrise`、`moonset`、`moonPhase`、`moonIllumination` | 月升-月落窗口内（跨午夜处理：moonset≤moonrise 视作次日）月亮可见，沿弧线移动；亮度 = `intensity × moonDim × (0.35+0.65*elev) × illumF`；`moonPhaseIndex(phase)` 从 28 张贴图选一张；新月附近 illumF≈0 时不画 |
| 月相接口 `moonPhase[].value` | `moonPhase` 0..1 | 0=新月，0.5=满月；28 档贴图 `moon-phase-00..27.png` |
| `moonPhase[].illumination` | `moonIllumination` % | 传 null 时由 `moonPhase` 用 `moonIlluminationOf` 推算 |

`deriveRuntime()` 还在 `setCondition` / `resetCondition` 时调用（使用当前 `params`）并清零 `cloudDrift`。`setParams(Partial<WeatherParams>)` 做浅合并后立即重算。

**降水强度分档（`precipPct`）**：`qweather.ts` 每个降水天气码都带 `precipPct`（0..100），`PRECIP_REF_PCT` 给出各场景基准（drizzle 15、rain 40、heavyRain 80、thunderstorm 50、sleet 35、snow 40、heavySnow 75）。`codeMul = clamp(precipPct / ref, 0.08, 2.4)`，再乘 `popFactor * precipFactor` 得 `intensity`：

- `precipMul = min(2.4, intensity)` → 粒子出生率倍率
- `alphaMul = 0.55 + 0.45 * min(1, intensity)` → 粒子 alpha 倍率
- `tileMul = 0.3 + 0.7 * min(2, intensity)` → 雨丝/雪点平铺层不透明度倍率

实测纹理能量区分度：小雨 0.47 → 中雨 0.61 → 大雨 1.16 → 暴雨 1.67 → 特大暴雨 2.20；小雪 0.38 → 中雪 0.58 → 大雪 1.01 → 暴雪 1.42。

## 6. 开发面板与 URL 参数（useWeatherPreview.ts / WeatherDevPanel.vue）

状态在 `useWeatherPreview()`，面板通过 `useWeatherPreviewState()` 读写同一份。仅 `import.meta.env.DEV` 显示，位置右上角、可滚动。内容：

- 天气码下拉（54 条 `QWEATHER_CONDITIONS`）→ `condition = qweatherScene(code)`，切换时云量/云高重置。
- 白天/夜晚按钮（`selectTod`：白天跳到日出日落中点、夜晚跳 00:00）；旁边显示 `{{ condition }} · {{ fmtHour(time) }}`。
- 分组「云与降水（cloud / pop / precip）」：只读「降水强度」（当前天气码 `precipPct%` 或 `—`）、彩虹开关（`.weather-dev-toggle`）+ 提示（当前场景是否具备彩虹条件）、云量 0..100、云高 0..100（`cloudShift = ((50 - height)/50) * 320`）、降水概率、降水量 0..20mm。
- 彩虹下方的「触发流星」按钮：所有场景均可点击，晴夜更明显。属于一次性动作，不写入 URL。
- 分组「风」：风速 0..60 km/h、风向 0..360°（显示 `windDirLabel`）。
- 分组「气温与空气」：气温 -30..50℃、湿度 0..100%、AQI 0..500（显示等级文案）、首要污染物下拉。
- 分组「天文」：时间 0..24（步进 0.25）、日出 0..12、日落 12..24、月升 0..24、月落 0..24、月相 0..27（显示月相名 + 照明度 %）。

`time / sunrise / sunset` 变化时自动用 `weatherTodFor` 更新 `tod`。所有状态通过 `syncUrl()` 以 `history.replaceState` 同步到 URL query（仅非默认值写入），支持刷新/分享复现：

`code, tod, cover, height, wind, winddir, temp, hum, pop, precip, aqi, poll, time, sunrise, sunset, moonrise, moonset, moon(0..1), rainbow(1), weather`（`weather` 为旧版场景名参数，仍兼容读取但同步时会删除）。

`WeatherBackground` 只接收 `view`（`WeatherView`）、`active`、`contained`。`active` 由 `IntersectionObserver` 控制，时钟样式滑出视口时暂停渲染循环。背景内部按 `view.scene/tod/cover/cloudShift/params` 分别调用渲染器。

## 7. 素材来源与处理

所有素材放在 `src/components/weather/assets/weather/`（云场在 `assets/clouds/`）。

- **Mica（Apple Weather 素材包，来源 `/Users/mingfu/Downloads/Apple Weather/Mica/*.heic`）**：macOS 上 `sips -s format png` 转 PNG 后复制进来（浏览器只有 Safari 能解 HEIC）。
  - 粒子：`rain-frames.png`（Sleet-Frames，4×1 帧，14fps）、`snow.png`（Snow-Flake-Small）、`snow-big.png`、`snow-streak.png`、`hail.png`（3×3 帧）、`debris.png`（落叶）、`star.png`（Star-Frames，2×4 帧，4fps）。
  - 平铺：`tile.png`（caml 原版雨丝）、`raindrops.png`（Raindrop-Tile-Light）、`snowtile.png`（Snow-Tile-One）。
  - 云带：仅加载 `storm-scattered-day/night.png`（768×256）、`storm-day/night.png`（1280×334）。`cirrus-1/2/3.png`、`overcast-band.png`、`drizzle-band.png`、`cumulus-storm.png` 和 `cumulus-neutral.png` 只保留源文件。
  - 其它：`sun-rays.png`、`lens-flare.png`、`meteor.png`、`bolt.png`、`scattered-flash.png`、`rainbow.png`、`flicker-day-01..06.png`、`flicker-night-01..06.png`、`glow-day.png`、`glow-night.png`、`glow-night-flurries.png`、`glow-night-snow-showers.png`。
  - 月相：Mica `moonPhase0..27.png`（400×400）经 PIL 缩到 256×256，存为 `moon-phase-00..27.png`（0=新月黑盘，14=满月），`assets.ts` 用 `import.meta.glob('./assets/weather/moon-phase-*.png', { eager: true, query: '?url', import: 'default' })` 排序导出 `MOON_PHASES`。旧的单张 `moon.png` 已删除。
- **caml VFX 云场**：`VFX/*.ktx` 是 ASTC 压缩纹理，经 `tools/ktx-decode/decode_ktx.py` 解码，再由 `derive_clouds.py` 裁出 Blanket 下半浓密云体导出 1024×512 的 `field-00X.png`：R = 覆盖密度（直方图均衡 0..1），G = 云体明暗。对应关系：field001/003/006 = Stratus（层云/雨云），field002 = Altostratus，field004 = Cirrus，field005 = Cumulonimbus（雷暴/厚阴）。运行时用 `shadow/light` 混色并按 `cover` 阈值化 alpha。
- 注意：仓库内没有 `tools/` 目录（解码脚本可能在上游仓库或已清理），只有最终 PNG；不要尝试重新运行 KTX 流程，除非重新拉取工具。

## 8. 历史调整：对照 macOS 天气 App 截图的优化（`4d328f0`）

用户提供了 3 张 macOS 天气 App 截图（晴天蓝天小太阳+稀薄卷云；晴夜满天星+清晰月亮；夜晚立体云层），对比后做了：

1. clear/partlyCloudy 白天：缩小太阳（radius 0.013/0.015）、加镜头光斑（宽度 1.05→0.92 视口）、天空改上深下浅、接入 Mica 卷云三层（程序云清空）。
2. clear night：`MAX_STARS` 192→480，数量随视口面积变化（`min(480, round(175 * clamp01(vwd/DW) + 30))`），星点纵向铺到 `vhd*0.92`，scale/alpha 分层；月亮光晕公式收敛为 `vec3(0.52,0.64,0.86)*(exp(-dist²/(r²*9))*0.26 + exp(-dist²/(r²*2))*0.12)`。
3. overcast/snow/heavySnow：改用 `overcastBand` + `cumulusNeutral`/`cumulusStorm` 云带组合（按昼夜给不同 `tint`、`opacity`、`fade`），重做夜空渐变。
4. `BG_GLOW_OPACITY` 调整：clear [0.35,0.1]、partlyCloudy [0.4,0.12]、cloudy [0.5,0.2]、overcast [0.55,0.35]、snow [0.7,0.35]、heavySnow [0.7,0.35]。
5. `FS_BACKDROP` 增加 `u_tint`，`BackdropSpec` 增加 `tint`，`drawBackdrops()` 按 `cover` 缩放并应用 `cloudShift`/`cloudDrift`。

## 9. 验证方式

```bash
cd web
npm run type-check
npm run build
npm run dev   # 默认 vite 开发服务，可用 --port 5199
```

开发页面进入天气时钟样式后，面板与 URL 参数可直接切换场景/参数。建议在 `?code=101&tod=day` 等 URL 上逐个核对。

截图核对经验（无头浏览器，参考之前 `/tmp/shot-cmp.mjs` 的做法）：用 Playwright 打开 `http://127.0.0.1:<port>/?...`，等待 WebGL 渲染稳定（约 2–3s），先执行 `document.querySelector('.weather-dev-panel')?.style.setProperty('display','none')` 隐藏面板再截图；多场景拼成一张对比图检查。常用检查用例：`clear` day/night、`partlyCloudy` day、`cloudy` day、`overcast` day/night、`snow` day/night、`heavySnow` night、`thunderstorm` day/night、`rain` day/night。

## 10. 未完成与后续建议

1. **真实 API 接入**：客户端已支持城市搜索、逐小时/每日预报、分钟级降水、实时空气质量、日出日落、月相和太阳高度角（`src/lib/qweather`）。接下来用这些结果经 `buildWeatherView` 填 `WeatherView`。信息层挂到 `.weather-info`。请求走服务端代理或用户自填 API KEY，避免在前端泄露凭据。
2. **夜间天气码图标**：和风天气码有 day/night 两套图标（如 100 晴 vs 150 晴夜等），当前 `qweather.ts` 只有白天码；接入时需按夜间图标码映射到同场景的 night 形态。
3. **时间自动推进**：目前 `time` 是手调静态值；实时场景下需要按系统时间推进太阳/月亮/昼夜切换（注意 `weatherTodFor` 与 `sunArc`/`effectiveMoon` 已按 `params.time` 计算，只需定期更新 time）。
4. **云层调整**：优先调整云量与配色；修改共享模板会同时影响多个天气码，需对照 300–304 原始观感。
5. **雷暴/彩虹联动**：彩虹已可开但不会随雨停/太阳出现自动触发；雷暴的闪电与降水强度、天色变暗也可进一步联动。
6. **性能**：粒子上限 `MAX_INST = 24576`，暴雨/大暴雨场景出生率较高，移动端需关注；面板隐藏逻辑只在 DEV。
7. **`origin/feature/weather` 落后一个提交 `4d328f0`**，需要时 push。

## 11. 修改注意事项

- 所有场景参数集中在 `conditions.ts`，改观感优先调 `sky / c / bd / cirrusBackdrops / emitter` 参数，不要硬编码进 shader。
- 任何新的 `WeatherParams` 字段：同步改 `types.ts` 注释、`params.ts` 默认值（保持默认值画面不变）、`view.ts` 的 `WeatherViewInput`、`useWeatherPreview.ts` 的面板字段与 URL 同步，以及 `WeatherRenderer.deriveRuntime()`；若涉及新贴图再改 `assets.ts` 与加载/释放逻辑（`load()` / `destroy()` 中 `tex` 字段要成对处理）。
- 场景数值改动后请用无头截图核对 `clear / overcast / snow / heavySnow / thunderstorm / rain` 等代表场景，确认没有回归。
- 不要删除 `.workbuddy` 目录；不要新建分支；提交信息用 `feat(weather): ...` 风格。
