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

/** 天空渐变：垂直 stops 插值 + 顶部云隙天光 + 抖动防色带 */
export const FS_SKY = `#version 300 es
precision highp float;
in vec2 v_uv;
uniform vec4 u_stops[6];   // rgb + 位置(0=顶,1=底)
uniform int  u_n;
uniform float u_glow;
uniform float u_aspect;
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
  o = vec4(col, a * vf * u_opacity);
}`

/** 粒子：instanced quad，位置/缩放/透明度来自实例属性 a_inst */
export const VS_PART = `#version 300 es
precision highp float;
layout(location=0) in vec2 a_corner;   // 0..1 四角
layout(location=1) in vec4 a_inst;     // x, y, scale, alpha
uniform vec4  u_xf;                    // S, OX, VW, VH （css px）
uniform float u_oy;
uniform vec2  u_sprite;                // 贴图自然尺寸（设计单位）
out vec2 v_uv; out float v_a;
void main(){
  vec2 pos = a_inst.xy + (a_corner - 0.5) * u_sprite * a_inst.z;
  vec2 dev = pos * u_xf.x + vec2(u_xf.y, u_oy);
  vec2 clip = vec2(dev.x / u_xf.z * 2.0 - 1.0, 1.0 - dev.y / u_xf.w * 2.0);
  gl_Position = vec4(clip, 0.0, 1.0);
  v_uv = a_corner; v_a = a_inst.w;
}`

export const FS_PART = `#version 300 es
precision highp float;
in vec2 v_uv; in float v_a;
uniform sampler2D u_tex;
out vec4 o;
void main(){ vec4 s = texture(u_tex, v_uv); o = vec4(s.rgb, s.a * v_a); }`
