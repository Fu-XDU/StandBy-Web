/**
 * 全屏三角形：覆盖整个视口。
 * 顶点在 clip (-1,-1) (3,-1) (-1,3)，可见区域是 p=0..1 那部分，
 * 所以 uv 直接取 p（在可见边缘恰好是 0..1），而不是 p*0.5。
 */
export const VS_FULL = `#version 300 es
precision highp float;
out vec2 v_uv;
void main(){
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  v_uv = p;                             // 视口内 0..1，y=0 是屏幕底部
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`

/**
 * 天空：垂直 stops 插值 + 顶部云隙天光 + 太阳/月亮光晕 + 星空 + 雾霾色罩 + 闪电闪白。
 */
export const FS_SKY = `#version 300 es
precision highp float;
in vec2 v_uv;
uniform vec4 u_stops[6];   // rgb + 位置(0=顶,1=底)
uniform int  u_n;
uniform float u_glow;
uniform float u_aspect;
uniform float u_time;
uniform float u_star;      // 星空强度 0..1
uniform vec4  u_sun;       // x, y(0=顶), radius, intensity
uniform vec3  u_sunColor;
uniform vec4  u_moon;      // x, y(0=顶), radius, intensity（只画光晕，月面用贴图）
uniform vec4  u_veil;      // rgb, amount
uniform float u_flash;     // 闪电 0..1
out vec4 o;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  float y = 1.0 - v_uv.y;                // 0 顶 → 1 底
  vec3 c = u_stops[0].rgb;
  for (int i = 0; i < 5; i++) {
    if (i + 1 >= u_n) break;
    if (y >= u_stops[i].a) {
      float t = clamp((y - u_stops[i].a) / max(u_stops[i+1].a - u_stops[i].a, 1e-5), 0.0, 1.0);
      c = mix(u_stops[i].rgb, u_stops[i+1].rgb, t);
    }
  }
  vec2 d = vec2((v_uv.x - 0.5) * u_aspect, y - 0.05);
  c += vec3(1.0) * exp(-dot(d, d) * 5.0) * u_glow;      // 顶部云隙天光

  // 太阳：亮核 + 多层光晕
  if (u_sun.w > 0.0) {
    vec2 sd = vec2((v_uv.x - u_sun.x) * u_aspect, y - u_sun.y);
    float dist = length(sd);
    float r = max(u_sun.z, 0.004);
    float glow = exp(-dist * dist / (r * r * 9.0)) * 0.50 + exp(-dist * dist / (r * r * 2.2)) * 0.32;
    c += u_sunColor * glow * u_sun.w;
    c = mix(c, vec3(1.0, 0.985, 0.94), smoothstep(r, r * 0.82, dist) * min(u_sun.w, 1.0));
  }

  // 月亮外圈冷光晕（月面本身由贴图绘制）
  if (u_moon.w > 0.0) {
    vec2 md = vec2((v_uv.x - u_moon.x) * u_aspect, y - u_moon.y);
    float dist = length(md);
    float r = max(u_moon.z, 0.004);
    c += vec3(0.52, 0.64, 0.86) * (exp(-dist * dist / (r * r * 9.0)) * 0.26 + exp(-dist * dist / (r * r * 2.0)) * 0.12) * u_moon.w;
  }

  // 星空：网格哈希撒点 + 轻微闪烁，靠近地平线淡出
  if (u_star > 0.0) {
    vec2 sp = vec2(v_uv.x * u_aspect, y) * 110.0;
    vec2 cell = floor(sp);
    vec2 f = fract(sp) - 0.5;
    float h = hash(cell);
    if (h > 1.0 - u_star * 0.28) {
      vec2 jitter = vec2(hash(cell + 3.7), hash(cell + 8.3)) - 0.5;
      float starD = length(f - jitter * 0.55);
      float tw = 0.68 + 0.32 * sin(u_time * (0.7 + h * 2.2) + h * 40.0);
      float s = smoothstep(0.14, 0.0, starD) * (0.25 + 0.75 * hash(cell + 12.1)) * tw;
      s *= smoothstep(1.0, 0.42, y);
      c += vec3(0.82, 0.90, 1.0) * s * u_star;
    }
  }

  // 雾/霾/沙尘：整屏色罩
  if (u_veil.a > 0.0) c = mix(c, u_veil.rgb, u_veil.a);

  // 闪电
  c += vec3(0.13, 0.16, 0.23) * u_flash;

  c += (hash(gl_FragCoord.xy) - 0.5) / 255.0;           // 抖动防色带
  o = vec4(c, 1.0);
}`

/** 雨纹 tile：重复平铺 + 向下滚动（uv 减 scroll → 纹理向下走） */
export const FS_TILE = `#version 300 es
precision highp float;
in vec2 v_uv;
uniform vec2  u_vp;        // css 视口宽高
uniform vec3  u_map;       // S, OX, OY
uniform float u_period;    // 375 设计单位
uniform float u_scroll;    // 已向下滚动的设计单位（0..period 循环）
uniform float u_opacity;
uniform sampler2D u_tex;
out vec4 o;
void main(){
  vec2 d = vec2((v_uv.x * u_vp.x - u_map.y) / u_map.x, ((1.0 - v_uv.y) * u_vp.y - u_map.z) / u_map.x);
  vec2 uv = d / u_period - vec2(0.0, u_scroll / u_period);
  vec4 t = texture(u_tex, uv);
  o = vec4(t.rgb, t.a * u_opacity);
}`

/**
 * 全屏贴图叠加（太阳光线等）：u_uv 直接从屏幕顶部映射，配合加色混合使用。
 */
export const FS_OVERLAY = `#version 300 es
precision highp float;
in vec2 v_uv;
uniform sampler2D u_tex;
uniform float u_opacity;
out vec4 o;
void main(){
  vec4 t = texture(u_tex, vec2(v_uv.x, 1.0 - v_uv.y));
  o = vec4(t.rgb, t.a * u_opacity);
}`

/**
 * VFX 云层（云场）：全屏绘制。世界坐标横向按 period 平铺、纵向映射到 [top, top+height]。
 * 贴图 R = 覆盖密度（0..1 均匀分布），按云量 cover 做阈值裁剪出云形；
 * G = 云体明暗，做 shadow→light 的 mix。
 * 纵向 envelope 让云只占视口上方：从 taper 处开始变薄，到层底完全透明。
 */
export const FS_CLOUD_FIELD = `#version 300 es
precision highp float;
in vec2 v_uv;
uniform vec2  u_vp;        // css 视口宽高
uniform vec3  u_map;       // S, OX, OY
uniform vec4  u_layer;     // period(设计单位), top, height, offset(0..1)
uniform vec4  u_shape;     // cover(该层有效云量 0..1), taper, soft, topFade
uniform vec3  u_shadow;    // 云体暗部颜色
uniform vec3  u_light;     // 云体亮部颜色
uniform float u_opacity;
uniform float u_flash;     // 闪电照亮云体
uniform sampler2D u_tex;
out vec4 o;
void main(){
  vec2 screen = vec2(v_uv.x * u_vp.x, (1.0 - v_uv.y) * u_vp.y);
  vec2 w = vec2((screen.x - u_map.y) / u_map.x, (screen.y - u_map.z) / u_map.x);
  float v = (w.y - u_layer.y) / u_layer.z;      // 0 = 层顶，1 = 层底
  if (v < 0.0 || v > 1.0) { o = vec4(0.0); return; }
  float u = w.x / u_layer.x + u_layer.w;
  vec4 c = texture(u_tex, vec2(u, v));
  // 云量阈值：cover=0 时阈值在 1 以上（全透明），cover=1 时阈值 ≤ 0（全满）
  float t = mix(1.0 + u_shape.z, -u_shape.z, u_shape.x);
  float a = smoothstep(t - u_shape.z, t + u_shape.z, c.r);
  // 纵向包络：上方厚、下方薄，层底归零 → 云只出现在天空上方
  // topFade 仅在云层被整体下移、层顶进入视口时起作用（柔和淡入，避免硬边）
  float vf = smoothstep(0.0, u_shape.w, v) * (1.0 - smoothstep(u_shape.y, 1.0, v));
  vec3 col = mix(u_shadow, u_light, c.g);
  col += vec3(0.75, 0.82, 1.0) * u_flash * (0.25 + 0.75 * c.g);
  o = vec4(col, a * vf * u_opacity);
}`

/**
 * Mica 云带背景（雷暴主云层）：横向按 period 平铺、纵向映射到 [top, top+height] 的矩形内，
 * 矩形外透明。贴图自带 alpha（day 原图 alpha；night 由亮度派生 alpha）。
 */
export const FS_BACKDROP = `#version 300 es
precision highp float;
in vec2 v_uv;
uniform vec2  u_vp;        // css 视口宽高
uniform vec3  u_map;       // S, OX, OY
uniform vec4  u_rect;      // top, height, period, offset(0..1)
uniform vec2  u_fade;      // topFade, bottomFadeStart
uniform float u_opacity;
uniform vec3  u_tint;      // 贴图颜色倍率（夜间/风暴调色）
uniform sampler2D u_tex;
out vec4 o;
void main(){
  vec2 screen = vec2(v_uv.x * u_vp.x, (1.0 - v_uv.y) * u_vp.y);
  vec2 w = vec2((screen.x - u_map.y) / u_map.x, (screen.y - u_map.z) / u_map.x);
  float v = (w.y - u_rect.x) / u_rect.y;
  if (v < 0.0 || v > 1.0) { o = vec4(0.0); return; }
  float u = w.x / u_rect.z + u_rect.w;
  vec4 t = texture(u_tex, vec2(u, v));
  // 顶部柔入、下半段渐隐，避免云带下沿出现硬边
  float fade = smoothstep(0.0, max(u_fade.x, 1e-4), v) * (1.0 - smoothstep(u_fade.y, 1.0, v));
  o = vec4(t.rgb * u_tint, t.a * u_opacity * fade);
}`

/**
 * 矩形贴图（彩虹等）：按设计坐标矩形 [x, y, w, h]（y 从顶部向下）映射，矩形外透明。
 */
export const FS_RECT = `#version 300 es
precision highp float;
in vec2 v_uv;
uniform vec2  u_vp;        // css 视口宽高
uniform vec3  u_map;       // S, OX, OY
uniform vec4  u_rect;      // x, y, w, h（设计单位，y 向下）
uniform float u_opacity;
uniform sampler2D u_tex;
out vec4 o;
void main(){
  vec2 screen = vec2(v_uv.x * u_vp.x, (1.0 - v_uv.y) * u_vp.y);
  vec2 w = vec2((screen.x - u_map.y) / u_map.x, (screen.y - u_map.z) / u_map.x);
  vec2 uv = (w - u_rect.xy) / u_rect.zw;
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) { o = vec4(0.0); return; }
  vec4 t = texture(u_tex, uv);
  o = vec4(t.rgb, t.a * u_opacity);
}`

/**
 * 定位发光四边形（加色）：雷暴闪烁帧 / 闪电光束 / 镜头光斑 / 流星共用。
 * u_quad = (cx, cy, halfW, halfH)，x、y 为屏幕归一化（y 0=顶），宽高为屏幕比例；
 * u_rot 为贴图顺时针旋转角（弧度，y-down）；输出 rgb * a * gain 叠加到画面。
 */
export const FS_GLOW = `#version 300 es
precision highp float;
in vec2 v_uv;
uniform vec4  u_quad;      // cx, cy, halfW, halfH
uniform float u_rot;       // 贴图旋转（弧度）
uniform float u_gain;
uniform sampler2D u_tex;
out vec4 o;
void main(){
  float y = 1.0 - v_uv.y;
  vec2 p = vec2(v_uv.x - u_quad.x, y - u_quad.y) / max(u_quad.zw, vec2(1e-5));
  float c = cos(u_rot), s = sin(u_rot);
  vec2 q = vec2(p.x * c + p.y * s, -p.x * s + p.y * c);
  if (abs(q.x) > 1.0 || abs(q.y) > 1.0) { o = vec4(0.0); return; }
  vec4 t = texture(u_tex, q * 0.5 + 0.5);
  o = vec4(t.rgb * t.a * u_gain, 1.0);
}`

/** 粒子/精灵：instanced quad；支持序列帧（u_sheet = cols, rows, frames, fps，每帧按实例位置错开相位） */
export const VS_PART = `#version 300 es
precision highp float;
layout(location=0) in vec2 a_corner;   // 0..1 四角
layout(location=1) in vec4 a_inst;     // x, y, scale, alpha
uniform vec4  u_xf;                    // S, OX, VW, VH （css px）
uniform float u_oy;
uniform vec2  u_sprite;                // 单帧贴图自然尺寸（设计单位）
uniform vec4  u_sheet;                 // cols, rows, frames, fps
uniform float u_time;
out vec2 v_uv; out float v_a;
void main(){
  vec2 pos = a_inst.xy + (a_corner - 0.5) * u_sprite * a_inst.z;
  vec2 dev = pos * u_xf.x + vec2(u_xf.y, u_oy);
  vec2 clip = vec2(dev.x / u_xf.z * 2.0 - 1.0, 1.0 - dev.y / u_xf.w * 2.0);
  gl_Position = vec4(clip, 0.0, 1.0);
  float cols = max(u_sheet.x, 1.0);
  float rows = max(u_sheet.y, 1.0);
  float frames = max(u_sheet.z, 1.0);
  float frame = 0.0;
  if (frames > 1.5 && u_sheet.w > 0.0) {
    float h = fract(sin(dot(a_inst.xy, vec2(12.9898, 78.233))) * 43758.5453);
    frame = floor(mod(h * frames + u_time * u_sheet.w, frames));
  }
  vec2 cell = vec2(mod(frame, cols), floor(frame / cols));
  v_uv = (a_corner + cell) / vec2(cols, rows);
  v_a = a_inst.w;
}`

export const FS_PART = `#version 300 es
precision highp float;
in vec2 v_uv; in float v_a;
uniform sampler2D u_tex;
uniform vec3 u_tint;
out vec4 o;
void main(){ vec4 s = texture(u_tex, v_uv); o = vec4(s.rgb * u_tint, s.a * v_a); }`
