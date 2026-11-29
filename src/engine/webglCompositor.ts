import {
  BlendMode,
  Composition,
  EffectInstance,
  EffectPreset,
  Layer,
  Transform,
} from '../types/editor';
import { evaluateKeyframes } from './keyframeEvaluator';
import { evaluateExpression, ExpressionContext } from './expressionSandbox';
import { getBaseEffect } from './effectsCatalog';

export interface MediaSourceMap {
  images: Map<string, HTMLImageElement | HTMLCanvasElement>;
  videos: Map<string, HTMLVideoElement>;
  audioLevels: Map<string, number>;
}

const VERTEX_SHADER = `#version 300 es
precision highp float;
in vec2 a_pos;
in vec2 a_uv;
uniform mat3 u_matrix;
out vec2 v_uv;
void main() {
  vec3 p = u_matrix * vec3(a_pos, 1.0);
  gl_Position = vec4(p.xy, 0.0, 1.0);
  v_uv = a_uv;
}`;

const QUAD_VERTEX_SHADER = `#version 300 es
precision highp float;
in vec2 a_pos;
in vec2 a_uv;
out vec2 v_uv;
void main() {
  gl_Position = vec4(a_pos, 0.0, 1.0);
  v_uv = a_uv;
}`;

const EFFECT_FRAGMENT_SHADER = `#version 300 es
precision highp float;
in vec2 v_uv;
uniform sampler2D u_tex;
uniform vec2 u_res;
uniform float u_time;
uniform int u_op;
uniform vec4 u_p0;
uniform vec4 u_p1;
uniform float u_mix;
uniform int u_effectOnly;
uniform float u_audioLevel;
out vec4 fragColor;

float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

vec3 hsl2rgb(vec3 c) {
  vec3 rgb = clamp(abs(mod(c.x * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
  return c.z + c.y * (rgb - 0.5) * (1.0 - abs(2.0 * c.z - 1.0));
}

vec3 rgb2hsl(vec3 c) {
  float maxc = max(c.r, max(c.g, c.b));
  float minc = min(c.r, min(c.g, c.b));
  float l = (maxc + minc) * 0.5;
  float d = maxc - minc;
  if (d < 1e-5) return vec3(0.0, 0.0, l);
  float s = l > 0.5 ? d / (2.0 - maxc - minc) : d / (maxc + minc);
  float h = 0.0;
  if (maxc == c.r) h = (c.g - c.b) / d + (c.g < c.b ? 6.0 : 0.0);
  else if (maxc == c.g) h = (c.b - c.r) / d + 2.0;
  else h = (c.r - c.g) / d + 4.0;
  return vec3(h / 6.0, s, l);
}

vec4 sampleSafe(vec2 uv) {
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return vec4(0.0);
  return texture(u_tex, uv);
}

void main() {
  vec4 orig = texture(u_tex, v_uv);
  vec4 col = orig;
  vec2 px = 1.0 / max(u_res, vec2(1.0));

  // 1: Gaussian / Box / Lens / Alpha Blur
  if (u_op == 1) {
    float r = clamp(u_p0.x, 0.0, 48.0);
    vec4 acc = orig * 0.22;
    float wsum = 0.22;
    for (int i = -2; i <= 2; i++) {
      for (int j = -2; j <= 2; j++) {
        if (i == 0 && j == 0) continue;
        vec2 off = vec2(float(i), float(j)) * px * (r * 0.35);
        float w = 1.0 / (1.0 + float(i*i + j*j));
        acc += sampleSafe(v_uv + off) * w;
        wsum += w;
      }
    }
    col = acc / wsum;
  }
  // 2: Directional / Radial / Zoom / Tilt-Shift Blur
  else if (u_op == 2) {
    float amt = u_p0.x;
    float mode = u_p0.y; // 0=dir, 1=radial, 2=zoom, 3=tilt
    vec2 dir = vec2(cos(u_p0.z), sin(u_p0.z)) * px * amt * 0.5;
    if (mode > 0.5 && mode < 1.5) {
      vec2 d = v_uv - vec2(0.5);
      dir = vec2(-d.y, d.x) * amt * 0.004;
    } else if (mode >= 1.5 && mode < 2.5) {
      dir = (v_uv - vec2(0.5)) * amt * 0.04;
    } else if (mode >= 2.5) {
      float distBand = smoothstep(0.1, 0.45, abs(v_uv.y - u_p0.z));
      dir = vec2(0.0, px.y * amt * distBand * 0.6);
    }
    vec4 acc = vec4(0.0);
    for (int i = -4; i <= 4; i++) {
      acc += sampleSafe(v_uv + dir * (float(i) / 4.0));
    }
    col = acc / 9.0;
  }
  // 3: Color Adjustments (B/C, HSL, Levels, Exposure, Temp, Oklab, Bleach)
  else if (u_op == 3) {
    float mode = u_p0.w;
    vec3 rgb = orig.rgb;
    if (mode < 0.5) {
      // Brightness / Contrast / Exposure
      rgb = rgb * pow(2.0, u_p0.z) + u_p0.x;
      rgb = (rgb - 0.5) * (1.0 + u_p0.y) + 0.5;
    } else if (mode < 1.5) {
      // HSL
      vec3 hsl = rgb2hsl(rgb);
      hsl.x = fract(hsl.x + u_p0.x / 360.0);
      hsl.y = clamp(hsl.y * (1.0 + u_p0.y), 0.0, 1.0);
      hsl.z = clamp(hsl.z + u_p0.z, 0.0, 1.0);
      rgb = hsl2rgb(hsl);
    } else if (mode < 2.5) {
      // Levels / Curves
      rgb = clamp((rgb - u_p0.x) / max(0.05, u_p0.z - u_p0.x), 0.0, 1.0);
      rgb = pow(rgb, vec3(1.0 / max(0.2, u_p0.y)));
    } else if (mode < 3.5) {
      // Temp / Tint / Color Balance
      rgb.r += u_p0.x * 0.25;
      rgb.b -= u_p0.x * 0.25;
      rgb.g += u_p0.y * 0.2;
    } else {
      // LUT Teal/Orange / Bleach
      float g = luma(rgb);
      vec3 teal = vec3(0.06, 0.45, 0.55);
      vec3 orange = vec3(0.95, 0.52, 0.18);
      vec3 graded = mix(teal * g * 1.4, orange * g * 1.25, smoothstep(0.25, 0.78, g));
      rgb = mix(rgb, graded, u_p0.x) + u_p0.y * 0.2;
    }
    col = vec4(clamp(rgb, 0.0, 1.0), orig.a);
  }
  // 4: Color Stylize (Gradient Map, Duotone, Invert, Threshold, Posterize, Colorize)
  else if (u_op == 4) {
    float mode = u_p0.w;
    float g = luma(orig.rgb);
    if (mode < 0.5) {
      col.rgb = mix(orig.rgb, 1.0 - orig.rgb, u_p0.x);
    } else if (mode < 1.5) {
      float t = smoothstep(u_p0.x - u_p0.y, u_p0.x + u_p0.y + 0.001, g);
      col.rgb = vec3(t);
    } else if (mode < 2.5) {
      float lv = max(2.0, u_p0.x);
      col.rgb = floor(orig.rgb * lv) / (lv - 1.0);
    } else {
      vec3 cA = hsl2rgb(vec3(u_p0.x / 360.0, 0.78, 0.25));
      vec3 cB = hsl2rgb(vec3(u_p0.y / 360.0, 0.88, 0.72));
      col.rgb = mix(orig.rgb, mix(cA, cB, g), clamp(u_p0.z, 0.0, 1.0));
    }
  }
  // 5: Light & Glow (Glow, Chromatic Glow, Flare, Leaks, Rays, Vignette, Grain)
  else if (u_op == 5) {
    float mode = u_p0.w;
    if (mode < 0.5) {
      // Glow / Bloom / Chromatic Glow
      vec4 blurSum = vec4(0.0);
      for (int i = -2; i <= 2; i++) {
        for (int j = -2; j <= 2; j++) {
          vec4 s = sampleSafe(v_uv + vec2(float(i), float(j)) * px * max(2.0, u_p0.z));
          float keep = smoothstep(u_p0.y, 1.0, luma(s.rgb));
          blurSum += s * keep;
        }
      }
      blurSum /= 25.0;
      col.rgb = clamp(orig.rgb + blurSum.rgb * u_p0.x, 0.0, 1.0);
    } else if (mode < 1.5) {
      // Vignette
      float d = distance(v_uv, vec2(0.5));
      float vig = smoothstep(u_p0.y, u_p0.y - 0.55, d);
      col.rgb = mix(orig.rgb * (1.0 - u_p0.x), orig.rgb, vig);
    } else if (mode < 2.5) {
      // Film Grain
      float n = (hash(v_uv * u_res / max(1.0, u_p0.y) + fract(u_time * 17.0)) - 0.5) * u_p0.x;
      col.rgb = clamp(orig.rgb + n, 0.0, 1.0);
    } else {
      // Light Leaks / Lens Flare / Rays
      vec2 src = vec2(u_p0.y, u_p0.z);
      float dist = distance(v_uv, src);
      float flare = exp(-dist * 4.5) * u_p0.x;
      float streak = exp(-abs(v_uv.y - src.y) * 28.0) * exp(-abs(v_uv.x - src.x) * 2.5) * u_p0.x * 0.9;
      vec3 tint = hsl2rgb(vec3(u_p1.x / 360.0, 0.85, 0.65));
      col.rgb = clamp(orig.rgb + tint * (flare + streak), 0.0, 1.0);
    }
  }
  // 6: Distort (Wave, Ripple, Twirl, Bulge, Lens, Mirror, Kaleidoscope, Page, Mesh)
  else if (u_op == 6) {
    float mode = u_p0.w;
    vec2 uv = v_uv;
    if (mode < 0.5) {
      uv.x += sin(uv.y * u_p0.y + u_p0.z + u_time * 2.0) * u_p0.x;
    } else if (mode < 1.5) {
      vec2 d = uv - 0.5;
      float r = length(d);
      uv += normalize(d + 1e-5) * sin(r * u_p0.y - u_p0.z - u_time * 4.0) * u_p0.x;
    } else if (mode < 2.5) {
      vec2 d = uv - 0.5;
      float r = length(d);
      if (r < u_p0.y) {
        float a = u_p0.x * (1.0 - r / max(0.01, u_p0.y));
        float ca = cos(a), sa = sin(a);
        uv = vec2(d.x * ca - d.y * sa, d.x * sa + d.y * ca) + 0.5;
      }
    } else if (mode < 3.5) {
      vec2 d = uv - 0.5;
      float r = length(d);
      float k = r < u_p0.y ? pow(r / max(0.01, u_p0.y), 1.0 - u_p0.x) * u_p0.y / max(1e-4, r) : 1.0;
      uv = d * k + 0.5;
    } else if (mode < 4.5) {
      // Mirror
      if (u_p0.x < 0.5) uv.x = abs(uv.x - 0.5) * 2.0 > 1.0 ? 1.0 - uv.x : uv.x;
      if (u_p0.x < 0.5) uv.x = uv.x > 0.5 ? 1.0 - uv.x : uv.x;
      else if (u_p0.x < 1.5) uv.y = uv.y > 0.5 ? 1.0 - uv.y : uv.y;
      else { uv.x = uv.x > 0.5 ? 1.0 - uv.x : uv.x; uv.y = uv.y > 0.5 ? 1.0 - uv.y : uv.y; }
    } else {
      // Kaleidoscope
      vec2 d = uv - 0.5;
      float seg = max(3.0, u_p0.x);
      float a = atan(d.y, d.x) + radians(u_p0.y);
      float slice = 6.2831853 / seg;
      a = mod(a, slice);
      a = abs(a - slice * 0.5);
      uv = length(d) * vec2(cos(a), sin(a)) + 0.5;
    }
    col = sampleSafe(clamp(uv, 0.0, 1.0));
  }
  // 7: Glitch & Retro (RGB Split, Scanlines, VHS, CRT, Datamosh, Digital Noise)
  else if (u_op == 7) {
    float mode = u_p0.w;
    if (mode < 0.5) {
      vec2 dir = vec2(cos(radians(u_p0.y)), sin(radians(u_p0.y))) * px * u_p0.x;
      float r = sampleSafe(v_uv + dir).r;
      float g = orig.g;
      float b = sampleSafe(v_uv - dir).b;
      col = vec4(r, g, b, orig.a);
    } else if (mode < 1.5) {
      float band = floor(v_uv.y * 42.0);
      float jit = (hash(vec2(band, floor(u_time * max(1.0, u_p0.y)))) - 0.5) * u_p0.x * 2.0;
      vec2 uv = vec2(fract(v_uv.x + jit), v_uv.y);
      col = sampleSafe(uv);
      col.r = sampleSafe(uv + vec2(px.x * 6.0, 0.0)).r;
    } else if (mode < 2.5) {
      // CRT / VHS
      float scan = 0.85 + 0.15 * sin(v_uv.y * u_res.y * 1.2);
      float warp = sin(v_uv.y * 14.0 + u_time * 5.0) * u_p0.x * 0.012;
      vec4 s = sampleSafe(vec2(v_uv.x + warp, v_uv.y));
      s.r = sampleSafe(vec2(v_uv.x + warp + px.x * 4.0 * u_p0.y, v_uv.y)).r;
      col = vec4(s.rgb * scan, s.a);
    } else {
      // Datamosh / Pixel Sort
      float bs = max(4.0, u_p0.x);
      vec2 block = floor(v_uv * u_res / bs) * bs / u_res;
      float n = hash(block + floor(u_time * 6.0));
      vec2 uv = n < u_p0.y ? block : v_uv;
      col = sampleSafe(uv);
    }
  }
  // 8: Stylise (Pixelate, Neon Edges, Emboss, Edge, Halftone, Cartoon)
  else if (u_op == 8) {
    float mode = u_p0.w;
    if (mode < 0.5) {
      vec2 stepUv = max(vec2(1.0), floor(u_res / max(2.0, u_p0.x)));
      col = sampleSafe(floor(v_uv * stepUv) / stepUv);
    } else if (mode < 1.5) {
      // Edge / Neon Edges
      vec3 cL = sampleSafe(v_uv - vec2(px.x, 0.0)).rgb;
      vec3 cR = sampleSafe(v_uv + vec2(px.x, 0.0)).rgb;
      vec3 cU = sampleSafe(v_uv - vec2(0.0, px.y)).rgb;
      vec3 cD = sampleSafe(v_uv + vec2(0.0, px.y)).rgb;
      float edge = length(cR - cL) + length(cD - cU);
      vec3 neon = hsl2rgb(vec3(u_p0.y / 360.0, 0.95, 0.58));
      col = vec4(clamp(edge * u_p0.x * neon, 0.0, 1.0), orig.a);
    } else if (mode < 2.5) {
      // Halftone
      vec2 cell = fract(v_uv * u_res / max(4.0, u_p0.x)) - 0.5;
      float d = length(cell);
      float r = sqrt(1.0 - luma(orig.rgb)) * 0.55;
      col = vec4(d < r ? vec3(0.08) : vec3(0.95), orig.a);
    } else {
      // Cartoon / Contours
      float steps = max(2.0, u_p0.x);
      vec3 q = floor(orig.rgb * steps) / steps;
      float e = length(sampleSafe(v_uv + px).rgb - orig.rgb);
      col = vec4(e > 0.18 ? vec3(0.05) : q, orig.a);
    }
  }
  // 9: Matte & Keying + Transitions
  else if (u_op == 9) {
    float mode = u_p0.w;
    if (mode < 0.5) {
      // Chroma Key
      vec3 hsl = rgb2hsl(orig.rgb);
      float targetH = u_p0.x / 360.0;
      float dh = min(abs(hsl.x - targetH), 1.0 - abs(hsl.x - targetH));
      float alphaMask = smoothstep(u_p0.y, u_p0.y + max(0.01, u_p0.z), dh + (1.0 - hsl.y) * 0.35);
      col = vec4(orig.rgb, orig.a * alphaMask);
    } else if (mode < 1.5) {
      // Luma Key
      float g = luma(orig.rgb);
      float alphaMask = smoothstep(u_p0.x, u_p0.x + max(0.01, u_p0.y), g);
      col = vec4(orig.rgb, orig.a * alphaMask);
    } else if (mode < 2.5) {
      // Alpha Invert
      col = vec4(orig.rgb, 1.0 - orig.a);
    } else {
      // Wipe Transition (Linear / Radial)
      float prog = u_p0.x;
      float f = max(0.01, u_p0.z);
      float coord = u_p0.y > 0.5 ? (atan(v_uv.y - 0.5, v_uv.x - 0.5) / 6.2831853 + 0.5) : v_uv.x;
      float mask = 1.0 - smoothstep(prog - f, prog + f, coord);
      col = orig * mask;
    }
  }
  // 10: Generators & Motion Tile / Echo
  else if (u_op == 10) {
    float mode = u_p0.w;
    if (mode < 0.5) {
      // Motion Tile
      vec2 tiled = fract(v_uv * vec2(u_p0.x, u_p0.y));
      col = sampleSafe(tiled);
    } else if (mode < 1.5) {
      // Noise / Fractal
      float n = hash(floor(v_uv * u_p0.x * 16.0) + floor(u_time * 12.0));
      col = vec4(mix(orig.rgb, vec3(n), u_p0.y), max(orig.a, u_p0.y));
    } else if (mode < 2.5) {
      // Grid / Stripes
      vec2 g = fract(v_uv * u_p0.x);
      float line = (g.x < u_p0.y || g.y < u_p0.y) ? 1.0 : 0.0;
      col = vec4(mix(orig.rgb, vec3(0.486, 0.36, 1.0), line * 0.85), max(orig.a, line));
    } else {
      // Audio Spectrum Bars
      float bars = max(8.0, u_p0.x);
      float idx = floor(v_uv.x * bars);
      float h = (0.2 + 0.75 * abs(sin(idx * 0.7 + u_time * 6.0))) * clamp(u_audioLevel * u_p0.y, 0.15, 1.4);
      float inBar = (fract(v_uv.x * bars) < 0.72 && v_uv.y < h) ? 1.0 : 0.0;
      vec3 barCol = mix(vec3(0.486, 0.36, 1.0), vec3(0.24, 0.88, 1.0), v_uv.y);
      col = vec4(mix(orig.rgb, barCol, inBar), max(orig.a, inBar));
    }
  }
  // 11: AE / Boris FX Sapphire Effects (S_Sharpen, S_BlurMoCurves, S_Shake, CC Light Sweep, CC Toner)
  else if (u_op == 11) {
    float mode = u_p0.w;
    if (mode < 0.5) {
      // S_Sharpen / AE Unsharp Mask (Laplacian / 8-tap unsharp mask with threshold)
      float amt = max(0.0, u_p0.x);
      float rad = max(0.5, u_p0.y);
      float thresh = max(0.0, u_p0.z);
      vec2 stepPx = px * rad;
      vec4 blur = (
        sampleSafe(v_uv + vec2(-stepPx.x, 0.0)) +
        sampleSafe(v_uv + vec2(stepPx.x, 0.0)) +
        sampleSafe(v_uv + vec2(0.0, -stepPx.y)) +
        sampleSafe(v_uv + vec2(0.0, stepPx.y)) +
        sampleSafe(v_uv + vec2(-stepPx.x, -stepPx.y)) * 0.707 +
        sampleSafe(v_uv + vec2(stepPx.x, -stepPx.y)) * 0.707 +
        sampleSafe(v_uv + vec2(-stepPx.x, stepPx.y)) * 0.707 +
        sampleSafe(v_uv + vec2(stepPx.x, stepPx.y)) * 0.707
      ) / 6.828;
      vec3 diff = orig.rgb - blur.rgb;
      float edgeMag = length(diff);
      float gate = smoothstep(thresh, thresh + 0.05, edgeMag);
      col = vec4(clamp(orig.rgb + diff * amt * gate, 0.0, 1.0), orig.a);
    } else if (mode < 1.5) {
      // S_BlurMoCurves (Z-dist zoom + rotate + mirror tile + curve motion blur)
      float zDist = max(0.35, u_p0.x);
      float ang = u_p0.y;
      float shiftX = u_p0.z;
      float blurAmt = clamp(u_p1.x, 0.0, 1.0);
      vec2 c = v_uv - vec2(0.5);
      float ca = cos(ang);
      float sa = sin(ang);
      vec2 ruv = vec2(c.x * ca - c.y * sa, c.x * sa + c.y * ca) / zDist + vec2(0.5) + vec2(shiftX, 0.0);
      vec2 muv = abs(mod(ruv, 2.0) - 1.0);
      vec4 acc = vec4(0.0);
      for (int i = -3; i <= 3; i++) {
        float t = float(i) / 3.0;
        vec2 suv = mix(muv, vec2(0.5) + (muv - vec2(0.5)) * (1.0 + t * blurAmt * 0.14), 0.75);
        acc += texture(u_tex, clamp(abs(mod(suv, 2.0) - 1.0), 0.001, 0.999));
      }
      col = acc / 7.0;
    } else if (mode < 2.5) {
      // S_Shake (AE/Sapphire procedural jitter + tilt + directional smear)
      float amp = u_p0.x;
      float freq = u_p0.y;
      float tilt = u_p0.z;
      float t = u_time * freq;
      float sx = (sin(t * 2.13) * 0.6 + sin(t * 5.71) * 0.4) * amp;
      float sy = (cos(t * 1.87) * 0.6 + cos(t * 4.93) * 0.4) * amp;
      float rot = sin(t * 1.43) * tilt;
      vec2 c = v_uv - vec2(0.5);
      float cr = cos(rot);
      float sr = sin(rot);
      vec2 uvShake = vec2(c.x * cr - c.y * sr, c.x * sr + c.y * cr) + vec2(0.5) + vec2(sx, sy);
      vec2 muv = abs(mod(uvShake, 2.0) - 1.0);
      vec4 acc = vec4(0.0);
      vec2 blurDir = vec2(sx, sy) * 0.45;
      for (int i = -2; i <= 2; i++) {
        vec2 suv = clamp(abs(mod(muv + blurDir * (float(i) / 2.0), 2.0) - 1.0), 0.001, 0.999);
        acc += texture(u_tex, suv);
      }
      col = acc / 5.0;
    } else if (mode < 3.5) {
      // CC Light Sweep
      float center = u_p0.x;
      float width = max(0.02, u_p0.y);
      float ang = u_p0.z;
      float intensity = u_p1.x;
      vec2 dir = vec2(cos(ang), sin(ang));
      float proj = dot(v_uv - vec2(center, 0.5), dir);
      float band = exp(-pow(proj / width, 2.0));
      vec3 sweepCol = vec3(1.0, 0.96, 0.86) * band * intensity * orig.a;
      col = vec4(clamp(orig.rgb + sweepCol, 0.0, 1.0), orig.a);
    } else {
      // CC Toner (Tritone shadow/highlight tint)
      float g = luma(orig.rgb);
      vec3 darkCol = hsl2rgb(vec3(u_p0.x / 360.0, 0.72, 0.18));
      vec3 midCol = hsl2rgb(vec3(mix(u_p0.x, u_p0.y, 0.5) / 360.0, 0.55, 0.5));
      vec3 hiCol = hsl2rgb(vec3(u_p0.y / 360.0, 0.8, 0.88));
      vec3 toned = g < 0.5 ? mix(darkCol, midCol, g * 2.0) : mix(midCol, hiCol, (g - 0.5) * 2.0);
      col = vec4(mix(orig.rgb, toned, clamp(u_p0.z, 0.0, 1.0)), orig.a);
    }
  }

  if (u_effectOnly == 1) {
    fragColor = vec4(abs(col.rgb - orig.rgb) * 2.0, col.a);
  } else {
    fragColor = mix(orig, col, clamp(u_mix, 0.0, 1.0));
  }
}`;

function mapEffectToShaderUniforms(
  fx: EffectInstance
): { op: number; p0: [number, number, number, number]; p1: [number, number, number, number] } {
  const base = getBaseEffect(fx.baseEffectId);
  const p = fx.params;
  const opName = base?.shaderOp ?? 'color_bc';

  switch (opName) {
    case 'blur_gaussian':
    case 'blur_box':
    case 'blur_lens':
    case 'blur_alpha':
      return { op: 1, p0: [p.radius ?? 10, p.quality ?? 2, p.highlight ?? 0, 0], p1: [0, 0, 0, 0] };
    case 'blur_directional':
      return { op: 2, p0: [p.amount ?? 18, 0, ((p.angle ?? 0) * Math.PI) / 180, 0], p1: [0, 0, 0, 0] };
    case 'blur_radial':
      return { op: 2, p0: [p.amount ?? 12, 1, 0, 0], p1: [0, 0, 0, 0] };
    case 'blur_zoom':
      return { op: 2, p0: [(p.strength ?? 0.25) * 30, 2, 0, 0], p1: [0, 0, 0, 0] };
    case 'blur_tilt_shift':
      return { op: 2, p0: [p.blur ?? 14, 3, p.focusY ?? 0.5, 0], p1: [0, 0, 0, 0] };
    case 'color_bc':
    case 'color_exposure':
      return { op: 3, p0: [p.brightness ?? p.offset ?? 0, p.contrast ?? 0, p.exposure ?? 0, 0], p1: [0, 0, 0, 0] };
    case 'color_hsl':
    case 'color_oklab':
      return { op: 3, p0: [p.hue ?? 0, p.saturation ?? (p.chroma ?? 1) - 1, p.lightness ?? p.luma ?? 0, 1], p1: [0, 0, 0, 0] };
    case 'color_levels':
    case 'color_curves':
      return { op: 3, p0: [p.blackPoint ?? p.shadows ?? 0, p.gamma ?? 1, p.whitePoint ?? 1, 2], p1: [0, 0, 0, 0] };
    case 'color_temp':
    case 'color_balance':
    case 'color_mix':
      return { op: 3, p0: [p.temp ?? p.warmth ?? 0, p.tint ?? p.magenta ?? 0, 0, 3], p1: [0, 0, 0, 0] };
    case 'color_lut':
    case 'color_bleach':
      return { op: 3, p0: [p.tealOrange ?? p.amount ?? 0.6, p.fade ?? p.contrast ?? 0.1, 0, 4], p1: [0, 0, 0, 0] };
    case 'color_invert':
      return { op: 4, p0: [p.amount ?? 1, 0, 0, 0], p1: [0, 0, 0, 0] };
    case 'color_threshold':
      return { op: 4, p0: [p.cutoff ?? 0.5, p.softness ?? 0.04, 0, 1], p1: [0, 0, 0, 0] };
    case 'color_posterize':
      return { op: 4, p0: [p.levels ?? 6, 0, 0, 2], p1: [0, 0, 0, 0] };
    case 'color_gradient_map':
    case 'color_duotone':
    case 'color_colorize':
      return { op: 4, p0: [p.hueA ?? p.hue ?? 255, p.hueB ?? p.hue ?? 190, p.strength ?? p.saturation ?? 0.85, 3], p1: [0, 0, 0, 0] };
    case 'light_glow':
    case 'light_chromatic_glow':
    case 'light_bloom':
      return { op: 5, p0: [p.intensity ?? 0.9, p.threshold ?? 0.4, p.radius ?? p.shift ?? 10, 0], p1: [0, 0, 0, 0] };
    case 'light_vignette':
      return { op: 5, p0: [p.amount ?? 0.55, p.roundness ?? 0.65, 0, 1], p1: [0, 0, 0, 0] };
    case 'light_grain':
      return { op: 5, p0: [p.amount ?? 0.1, p.size ?? 1.5, 0, 2], p1: [0, 0, 0, 0] };
    case 'light_flare':
    case 'light_leaks':
    case 'light_rays':
      return { op: 5, p0: [p.intensity ?? 0.85, p.posX ?? p.centerX ?? 0.7, p.posY ?? p.centerY ?? 0.3, 3], p1: [p.hue ?? 258, 0, 0, 0] };
    case 'distort_wave':
    case 'distort_turbulence':
    case 'distort_displace':
      return { op: 6, p0: [p.amplitude ?? p.amount ?? p.scaleX ?? 0.025, p.frequency ?? p.scale ?? 8, p.phase ?? 0, 0], p1: [0, 0, 0, 0] };
    case 'distort_ripple':
      return { op: 6, p0: [p.amplitude ?? 0.02, p.frequency ?? 18, p.phase ?? 0, 1], p1: [0, 0, 0, 0] };
    case 'distort_twirl':
      return { op: 6, p0: [p.angle ?? 2.2, p.radius ?? 0.5, 0, 2], p1: [0, 0, 0, 0] };
    case 'distort_bulge':
    case 'distort_lens':
    case 'distort_magnify':
    case 'distort_mesh':
    case 'distort_page':
    case 'distort_fold':
      return { op: 6, p0: [p.strength ?? p.k1 ?? p.bendX ?? 0.45, p.radius ?? 0.5, 0, 3], p1: [0, 0, 0, 0] };
    case 'distort_mirror':
      return { op: 6, p0: [p.mode ?? 0, 0, 0, 4], p1: [0, 0, 0, 0] };
    case 'distort_kaleidoscope':
      return { op: 6, p0: [p.segments ?? 6, p.angle ?? 0, 0, 5], p1: [0, 0, 0, 0] };
    case 'glitch_rgb':
      return { op: 7, p0: [p.amount ?? 7, p.angle ?? 0, 0, 0], p1: [0, 0, 0, 0] };
    case 'glitch_scan':
    case 'glitch_diffusion':
    case 'glitch_flicker':
      return { op: 7, p0: [p.jitter ?? p.amount ?? p.intensity ?? 0.05, p.speed ?? p.rate ?? 4, 0, 1], p1: [0, 0, 0, 0] };
    case 'glitch_vhs':
    case 'glitch_crt':
      return { op: 7, p0: [p.warp ?? p.scanlines ?? 0.55, p.bleed ?? p.curvature ?? 0.5, 0, 2], p1: [0, 0, 0, 0] };
    case 'glitch_datamosh':
    case 'glitch_pixelsort':
    case 'glitch_noise':
      return { op: 7, p0: [p.blockSize ?? 16, p.corrupt ?? p.amount ?? p.stretch ?? 0.45, 0, 3], p1: [0, 0, 0, 0] };
    case 'style_pixelate':
      return { op: 8, p0: [p.size ?? 12, 0, 0, 0], p1: [0, 0, 0, 0] };
    case 'style_neon_edges':
    case 'style_edge':
    case 'style_emboss':
    case 'style_sketch':
      return { op: 8, p0: [p.gain ?? p.strength ?? p.depth ?? 2.0, p.hue ?? 265, 0, 1], p1: [0, 0, 0, 0] };
    case 'style_halftone':
      return { op: 8, p0: [p.scale ?? 10, 0, 0, 2], p1: [0, 0, 0, 0] };
    case 'style_cartoon':
    case 'style_oil':
    case 'style_contours':
    case 'style_paper':
      return { op: 8, p0: [p.bands ?? p.steps ?? 5, 0, 0, 3], p1: [0, 0, 0, 0] };
    case 'matte_chroma':
      return { op: 9, p0: [p.hue ?? 120, p.tolerance ?? 0.22, p.softness ?? 0.08, 0], p1: [0, 0, 0, 0] };
    case 'matte_luma':
    case 'matte_choker':
      return { op: 9, p0: [p.threshold ?? 0.2, p.softness ?? 0.08, 0, 1], p1: [0, 0, 0, 0] };
    case 'matte_invert':
      return { op: 9, p0: [1, 0, 0, 2], p1: [0, 0, 0, 0] };
    case 'trans_linear':
    case 'trans_gradient':
    case 'trans_radial':
    case 'trans_slide':
    case 'trans_zoom':
    case 'trans_spin':
    case 'trans_glitch':
    case 'trans_flash':
    case 'trans_whip':
    case 'trans_cube':
      return { op: 9, p0: [p.progress ?? 0.5, opName === 'trans_radial' ? 1 : 0, p.feather ?? p.softness ?? 0.08, 3], p1: [0, 0, 0, 0] };
    case 'time_tile':
      return { op: 10, p0: [p.repeatX ?? 2, p.repeatY ?? 2, 0, 0], p1: [0, 0, 0, 0] };
    case 'gen_noise':
    case 'gen_fractal':
      return { op: 10, p0: [p.scale ?? 12, p.mix ?? 0.5, 0, 1], p1: [0, 0, 0, 0] };
    case 'gen_grid':
    case 'gen_stripes':
    case 'gen_ramp':
    case 'gen_particles':
      return { op: 10, p0: [p.cells ?? p.count ?? 10, p.thickness ?? 0.04, 0, 2], p1: [0, 0, 0, 0] };
    case 'gen_spectrum':
      return { op: 10, p0: [p.bars ?? 32, p.sensitivity ?? 1.4, 0, 3], p1: [0, 0, 0, 0] };
    case 'ae_s_sharpen':
      return { op: 11, p0: [p.amount ?? 1.75, p.radius ?? 1.8, p.threshold ?? 0.015, 0], p1: [0, 0, 0, 0] };
    case 'ae_s_blurmocurves':
      return {
        op: 11,
        p0: [p.zDist ?? 1.15, ((p.rotate ?? 6) * Math.PI) / 180, p.shiftX ?? 0.08, 1],
        p1: [p.blur ?? 0.45, 0, 0, 0],
      };
    case 'ae_s_shake':
      return {
        op: 11,
        p0: [p.amplitude ?? 0.022, p.frequency ?? 10, ((p.rotation ?? 2.5) * Math.PI) / 180, 2],
        p1: [0, 0, 0, 0],
      };
    case 'ae_cc_light_sweep':
      return {
        op: 11,
        p0: [p.center ?? 0.5, p.width ?? 0.18, ((p.angle ?? 32) * Math.PI) / 180, 3],
        p1: [p.intensity ?? 1.25, 0, 0, 0],
      };
    case 'ae_cc_toner':
      return { op: 11, p0: [p.hueA ?? 248, p.hueB ?? 188, p.amount ?? 0.78, 4], p1: [0, 0, 0, 0] };
    default:
      return { op: 0, p0: [0, 0, 0, 0], p1: [0, 0, 0, 0] };
  }
}

export function resolveLayerTransform(
  layer: Layer,
  layerIndex: number,
  time: number,
  comp: Composition
): { transform: Transform; opacity: number } {
  const evalProp = (path: string, base: number) => {
    let val = evaluateKeyframes(layer.keyframes[path], time, base, layer.loopMode);
    const expr = layer.expressions.find((e) => e.enabled && e.propertyPath === path);
    if (expr) {
      const ctx: ExpressionContext = {
        time,
        value: val,
        index: layerIndex,
        duration: comp.duration,
        fps: comp.fps,
        keyframes: layer.keyframes[path],
        thisLayer: {
          name: layer.name,
          index: layerIndex,
          inTime: layer.inTime,
          outTime: layer.outTime,
          opacity: layer.opacity,
          rotation: layer.transform.rotation,
          x: layer.transform.x,
          y: layer.transform.y,
          scaleX: layer.transform.scaleX,
          scaleY: layer.transform.scaleY,
        },
      };
      val = evaluateExpression(expr.code, ctx).value;
    }
    return val;
  };

  let fadeMul = 1;
  if (layer.fadeIn > 0 && time - layer.inTime < layer.fadeIn) {
    fadeMul *= Math.max(0, Math.min(1, (time - layer.inTime) / layer.fadeIn));
  }
  if (layer.fadeOut > 0 && layer.outTime - time < layer.fadeOut) {
    fadeMul *= Math.max(0, Math.min(1, (layer.outTime - time) / layer.fadeOut));
  }

  return {
    transform: {
      ...layer.transform,
      x: evalProp('transform.x', layer.transform.x),
      y: evalProp('transform.y', layer.transform.y),
      scaleX: evalProp('transform.scaleX', layer.transform.scaleX),
      scaleY: evalProp('transform.scaleY', layer.transform.scaleY),
      rotation: evalProp('transform.rotation', layer.transform.rotation),
    },
    opacity: Math.max(0, Math.min(100, evalProp('opacity', layer.opacity))) * fadeMul,
  };
}

function toCanvasCompositeOp(mode: BlendMode): GlobalCompositeOperation {
  switch (mode) {
    case 'darken':
    case 'darkest':
      return 'darken';
    case 'multiply':
      return 'multiply';
    case 'colorBurn':
    case 'linearBurn':
      return 'color-burn';
    case 'lighten':
    case 'brightest':
      return 'lighten';
    case 'screen':
      return 'screen';
    case 'colorDodge':
    case 'linearDodge':
      return 'color-dodge';
    case 'overlay':
      return 'overlay';
    case 'softLight':
      return 'soft-light';
    case 'hardLight':
      return 'hard-light';
    case 'difference':
      return 'difference';
    case 'exclusion':
      return 'exclusion';
    case 'hue':
      return 'hue';
    case 'saturation':
      return 'saturation';
    case 'color':
      return 'color';
    case 'luminosity':
      return 'luminosity';
    default:
      return 'source-over';
  }
}

export class WebGL2Compositor {
  private glCanvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext | null = null;
  private effectProgram: WebGLProgram | null = null;
  private scratch2D: HTMLCanvasElement;
  private scratchCtx: CanvasRenderingContext2D;
  private layerCanvas: HTMLCanvasElement;
  private layerCtx: CanvasRenderingContext2D;
  private maskCanvas: HTMLCanvasElement;
  private maskCtx: CanvasRenderingContext2D;
  private texA: WebGLTexture | null = null;
  private texB: WebGLTexture | null = null;
  private fboA: WebGLFramebuffer | null = null;
  private fboB: WebGLFramebuffer | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private glWidth = 0;
  private glHeight = 0;
  public readonly isWebGL2: boolean;

  constructor() {
    this.glCanvas = document.createElement('canvas');
    this.scratch2D = document.createElement('canvas');
    this.scratchCtx = this.scratch2D.getContext('2d')!;
    this.layerCanvas = document.createElement('canvas');
    this.layerCtx = this.layerCanvas.getContext('2d')!;
    this.maskCanvas = document.createElement('canvas');
    this.maskCtx = this.maskCanvas.getContext('2d')!;

    try {
      this.gl = this.glCanvas.getContext('webgl2', {
        alpha: true,
        premultipliedAlpha: false,
        preserveDrawingBuffer: true,
      });
    } catch {
      this.gl = null;
    }

    if (this.gl) {
      this.initGL(this.gl);
      this.isWebGL2 = Boolean(this.effectProgram);
    } else {
      this.isWebGL2 = false;
    }
  }

  private compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader | null {
    const sh = gl.createShader(type);
    if (!sh) return null;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      console.warn('GLSL compile warning:', gl.getShaderInfoLog(sh));
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  }

  private initGL(gl: WebGL2RenderingContext) {
    const vs = this.compileShader(gl, gl.VERTEX_SHADER, QUAD_VERTEX_SHADER);
    const fs = this.compileShader(gl, gl.FRAGMENT_SHADER, EFFECT_FRAGMENT_SHADER);
    if (!vs || !fs) return;

    const prog = gl.createProgram();
    if (!prog) return;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.warn('GLSL link warning:', gl.getProgramInfoLog(prog));
      return;
    }
    this.effectProgram = prog;

    // Fullscreen textured quad VAO
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([
        -1, -1, 0, 0,
         1, -1, 1, 0,
        -1,  1, 0, 1,
         1,  1, 1, 1,
      ]),
      gl.STATIC_DRAW
    );
    const posLoc = gl.getAttribLocation(prog, 'a_pos');
    const uvLoc = gl.getAttribLocation(prog, 'a_uv');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 16, 0);
    gl.enableVertexAttribArray(uvLoc);
    gl.vertexAttribPointer(uvLoc, 2, gl.FLOAT, false, 16, 8);
    gl.bindVertexArray(null);
    this.vao = vao;
  }

  private ensureFBOs(width: number, height: number) {
    const gl = this.gl;
    if (!gl) return;
    if (this.glWidth === width && this.glHeight === height && this.texA && this.texB) return;

    this.glCanvas.width = width;
    this.glCanvas.height = height;
    this.glWidth = width;
    this.glHeight = height;

    const makeTexFbo = () => {
      const tex = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      const fbo = gl.createFramebuffer()!;
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      return { tex, fbo };
    };

    if (this.texA) gl.deleteTexture(this.texA);
    if (this.texB) gl.deleteTexture(this.texB);
    if (this.fboA) gl.deleteFramebuffer(this.fboA);
    if (this.fboB) gl.deleteFramebuffer(this.fboB);

    const a = makeTexFbo();
    const b = makeTexFbo();
    this.texA = a.tex;
    this.fboA = a.fbo;
    this.texB = b.tex;
    this.fboB = b.fbo;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  private applyEffectStackGPU(
    sourceCanvas: HTMLCanvasElement,
    effects: EffectInstance[],
    time: number,
    audioLevel: number
  ): HTMLCanvasElement {
    const active = effects.filter((e) => e.enabled);
    if (active.length === 0 || !this.gl || !this.effectProgram || !this.vao) {
      return sourceCanvas;
    }

    const gl = this.gl;
    const w = sourceCanvas.width;
    const h = sourceCanvas.height;
    this.ensureFBOs(w, h);

    gl.viewport(0, 0, w, h);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.bindTexture(gl.TEXTURE_2D, this.texA);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sourceCanvas);

    gl.useProgram(this.effectProgram);
    gl.bindVertexArray(this.vao);

    let readTex = this.texA;
    let writeFbo = this.fboB;

    for (let i = 0; i < active.length; i++) {
      const fx = active[i];
      const uniforms = mapEffectToShaderUniforms(fx);
      const isLast = i === active.length - 1;

      gl.bindFramebuffer(gl.FRAMEBUFFER, isLast ? null : writeFbo);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, readTex);
      gl.uniform1i(gl.getUniformLocation(this.effectProgram, 'u_tex'), 0);
      gl.uniform2f(gl.getUniformLocation(this.effectProgram, 'u_res'), w, h);
      gl.uniform1f(gl.getUniformLocation(this.effectProgram, 'u_time'), time);
      gl.uniform1i(gl.getUniformLocation(this.effectProgram, 'u_op'), uniforms.op);
      gl.uniform4fv(gl.getUniformLocation(this.effectProgram, 'u_p0'), uniforms.p0);
      gl.uniform4fv(gl.getUniformLocation(this.effectProgram, 'u_p1'), uniforms.p1);
      gl.uniform1f(gl.getUniformLocation(this.effectProgram, 'u_mix'), fx.mix / 100);
      gl.uniform1i(gl.getUniformLocation(this.effectProgram, 'u_effectOnly'), fx.effectOnly ? 1 : 0);
      gl.uniform1f(gl.getUniformLocation(this.effectProgram, 'u_audioLevel'), audioLevel);

      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      if (!isLast) {
        readTex = writeFbo === this.fboB ? this.texB : this.texA;
        writeFbo = writeFbo === this.fboB ? this.fboA : this.fboB;
      }
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindVertexArray(null);
    return this.glCanvas;
  }

  private drawShapeToContext(ctx: CanvasRenderingContext2D, layer: Layer, time: number, comp: Composition) {
    const shape = layer.shape;
    if (!shape) return;
    const trimEnd = evaluateKeyframes(layer.keyframes['shape.trimEnd'], time, shape.trimEnd, layer.loopMode);
    const trimStart = evaluateKeyframes(layer.keyframes['shape.trimStart'], time, shape.trimStart, layer.loopMode);
    const w = shape.width;
    const h = shape.height;

    ctx.save();
    ctx.beginPath();

    if (shape.kind === 'oval') {
      ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2);
    } else if (shape.kind === 'rect') {
      ctx.rect(-w / 2, -h / 2, w, h);
    } else if (shape.kind === 'roundedRect') {
      const r = Math.min(shape.cornerRadius, w / 2, h / 2);
      ctx.roundRect(-w / 2, -h / 2, w, h, r);
    } else if (shape.kind === 'parallelogram') {
      const skew = w * 0.18;
      ctx.moveTo(-w / 2 + skew, -h / 2);
      ctx.lineTo(w / 2 + skew, -h / 2);
      ctx.lineTo(w / 2 - skew, h / 2);
      ctx.lineTo(-w / 2 - skew, h / 2);
      ctx.closePath();
    } else if (shape.kind === 'line') {
      ctx.moveTo(-w / 2, 0);
      ctx.lineTo(w / 2, 0);
    } else if (shape.kind === 'star') {
      const pts = Math.max(3, shape.sides) * 2;
      const outerR = Math.min(w, h) / 2;
      const innerR = outerR * shape.innerRadius;
      for (let i = 0; i < pts; i++) {
        const a = (i * Math.PI) / (pts / 2) - Math.PI / 2;
        const r = i % 2 === 0 ? outerR : innerR;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    } else if (shape.kind === 'polygon' || shape.kind === 'hexagon' || shape.kind === 'octagon') {
      const sides = shape.kind === 'hexagon' ? 6 : shape.kind === 'octagon' ? 8 : Math.max(3, shape.sides);
      const rad = Math.min(w, h) / 2;
      for (let i = 0; i < sides; i++) {
        const a = (i * Math.PI * 2) / sides - Math.PI / 2;
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    } else if (shape.kind === 'bezier' && shape.points.length >= 2) {
      const pts = shape.points;
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) {
        const prev = pts[i - 1];
        const curr = pts[i];
        ctx.bezierCurveTo(
          prev.x + prev.outX,
          prev.y + prev.outY,
          curr.x + curr.inX,
          curr.y + curr.inY,
          curr.x,
          curr.y
        );
      }
      if (shape.closed && pts.length > 2) {
        const last = pts[pts.length - 1];
        const first = pts[0];
        ctx.bezierCurveTo(
          last.x + last.outX,
          last.y + last.outY,
          first.x + first.inX,
          first.y + first.inY,
          first.x,
          first.y
        );
        ctx.closePath();
      }
    }

    if (shape.fillMode !== 'none' && shape.kind !== 'line') {
      if (shape.fillMode === 'linearGradient') {
        const g = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
        g.addColorStop(0, shape.fillColor);
        g.addColorStop(1, shape.fillColor2);
        ctx.fillStyle = g;
      } else if (shape.fillMode === 'radialGradient') {
        const g = ctx.createRadialGradient(0, 0, 4, 0, 0, Math.max(w, h) / 2);
        g.addColorStop(0, shape.fillColor2);
        g.addColorStop(1, shape.fillColor);
        ctx.fillStyle = g;
      } else {
        ctx.fillStyle = shape.fillColor;
      }
      ctx.fill();
    }

    if (shape.strokeEnabled && shape.strokeWidth > 0) {
      ctx.strokeStyle = shape.strokeColor;
      ctx.lineWidth = shape.strokeWidth;
      ctx.lineCap = shape.strokeCap;
      ctx.lineJoin = shape.strokeJoin;
      ctx.miterLimit = shape.strokeMiter;
      const perimeter = (w + h) * 2.4;
      const frac = Math.max(0, Math.min(1, (trimEnd - trimStart) / 100));
      if (frac < 0.999) {
        ctx.setLineDash([perimeter * frac, perimeter]);
        ctx.lineDashOffset = -(perimeter * (trimStart / 100) + (shape.trimOffset / 360) * perimeter);
      } else if (shape.strokeDash > 0) {
        ctx.setLineDash([shape.strokeDash, shape.strokeDash * 0.7]);
      }
      ctx.stroke();
    }

    // Apply animator wave/shake subtly on shape
    if (layer.animators.some((a) => a.enabled && a.type === 'shake')) {
      const s = Math.sin(time * 28 + comp.fps) * 4;
      ctx.translate(s, -s);
    }

    ctx.restore();
  }

  private drawTextToContext(ctx: CanvasRenderingContext2D, layer: Layer, time: number) {
    const td = layer.text;
    if (!td) return;

    ctx.save();
    let displayText = td.content || ' ';
    const elapsed = Math.max(0, time - layer.inTime);

    // Animator evaluation
    let animAlpha = 1;
    let animOffsetY = 0;
    let animScale = 1;
    let animRot = 0;
    for (const anim of layer.animators) {
      if (!anim.enabled) continue;
      const p = Math.max(0, Math.min(1, (elapsed - anim.offset) / 0.9));
      if (anim.type === 'typewriter') {
        const chars = Math.max(0, Math.round(displayText.length * p));
        displayText = displayText.slice(0, chars);
      } else if (anim.type === 'fade') {
        animAlpha *= p;
      } else if (anim.type === 'slide') {
        animOffsetY += (1 - p) * 60 * anim.intensity;
      } else if (anim.type === 'scalePop') {
        animScale *= p < 1 ? 0.5 + 0.5 * Math.sin(p * Math.PI * 0.7) * 1.15 : 1;
      } else if (anim.type === 'wave') {
        animOffsetY += Math.sin(time * 5) * 14 * anim.intensity;
      } else if (anim.type === 'shake') {
        ctx.translate(Math.sin(time * 37) * 6 * anim.intensity, Math.cos(time * 43) * 6 * anim.intensity);
      } else if (anim.type === 'spin') {
        animRot += (1 - p) * 0.6 * anim.intensity;
      }
    }

    ctx.globalAlpha *= animAlpha;
    ctx.translate(0, animOffsetY);
    ctx.scale(animScale, animScale);
    ctx.rotate(animRot);

    const fontStyle = `${td.italic ? 'italic ' : ''}${td.bold ? 'bold ' : td.fontWeight + ' '}${td.fontSize}px "${td.fontFamily}", sans-serif`;
    ctx.font = fontStyle;
    ctx.textAlign = td.align;
    ctx.textBaseline = 'middle';
    if ('letterSpacing' in ctx) {
      (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${td.tracking}px`;
    }
    if (td.rtl && 'direction' in ctx) {
      (ctx as CanvasRenderingContext2D & { direction: string }).direction = 'rtl';
    }

    const lines = displayText.split('\n');
    const lineH = td.fontSize * td.lineHeight;
    const totalH = lines.length * lineH;
    const maxLineW = Math.max(
      60,
      ...lines.map((ln) => ctx.measureText(ln).width)
    );

    if (td.bgBoxEnabled) {
      ctx.fillStyle = td.bgBoxColor;
      const bw = maxLineW + td.bgBoxPadding * 2;
      const bh = totalH + td.bgBoxPadding * 1.4;
      ctx.beginPath();
      ctx.roundRect(-bw / 2, -bh / 2, bw, bh, td.bgBoxRadius);
      ctx.fill();
    }

    if (td.glowEnabled) {
      ctx.shadowColor = td.glowColor;
      ctx.shadowBlur = td.glowSize;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 0;
    } else if (td.shadowEnabled) {
      ctx.shadowColor = td.shadowColor;
      ctx.shadowBlur = td.shadowBlur;
      ctx.shadowOffsetX = td.shadowOffsetX;
      ctx.shadowOffsetY = td.shadowOffsetY;
    }

    if (td.fillType === 'gradient') {
      const grad = ctx.createLinearGradient(-maxLineW / 2, -totalH / 2, maxLineW / 2, totalH / 2);
      grad.addColorStop(0, td.fillColor);
      grad.addColorStop(1, td.fillColor2);
      ctx.fillStyle = grad;
    } else {
      ctx.fillStyle = td.fillColor;
    }

    lines.forEach((line, idx) => {
      const y = (idx - (lines.length - 1) / 2) * lineH;
      if (Math.abs(td.curveRadius) > 20 && lines.length === 1) {
        const chars = Array.from(line);
        const r = td.curveRadius;
        const stepAngle = (td.fontSize * 0.65) / Math.abs(r);
        const startA = -((chars.length - 1) * stepAngle) / 2;
        chars.forEach((ch, ci) => {
          const a = startA + ci * stepAngle;
          ctx.save();
          ctx.translate(Math.sin(a) * r, (1 - Math.cos(a)) * r * Math.sign(r));
          ctx.rotate(r > 0 ? a : -a);
          if (td.strokeEnabled && td.strokeWidth > 0) {
            ctx.strokeStyle = td.strokeColor;
            ctx.lineWidth = td.strokeWidth;
            ctx.strokeText(ch, 0, 0);
          }
          ctx.fillText(ch, 0, 0);
          ctx.restore();
        });
      } else {
        if (td.strokeEnabled && td.strokeWidth > 0) {
          ctx.strokeStyle = td.strokeColor;
          ctx.lineWidth = td.strokeWidth;
          ctx.strokeText(line, 0, y);
        }
        ctx.fillText(line, 0, y);

        if (td.underline || td.lineThrough) {
          const w = ctx.measureText(line).width;
          ctx.fillRect(-w / 2, td.underline ? y + td.fontSize * 0.48 : y, w, Math.max(2, td.fontSize * 0.06));
        }
      }
    });

    ctx.restore();
  }

  private drawLayerContent(
    ctx: CanvasRenderingContext2D,
    layer: Layer,
    w: number,
    h: number,
    time: number,
    comp: Composition,
    media: MediaSourceMap,
    layerIndex: number
  ) {
    if (layer.type === 'solid' && layer.solid) {
      ctx.fillStyle = layer.solid.color;
      ctx.fillRect(0, 0, w, h);
      return;
    }

    if (layer.type === 'gradient' && layer.solid) {
      const grad =
        layer.solid.gradientType === 'radial'
          ? ctx.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, Math.max(w, h) * 0.65)
          : ctx.createLinearGradient(
              0,
              0,
              Math.cos((layer.solid.angle * Math.PI) / 180) * w,
              Math.sin((layer.solid.angle * Math.PI) / 180) * h
            );
      grad.addColorStop(0, layer.solid.color);
      grad.addColorStop(1, layer.solid.color2);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      return;
    }

    if (layer.type === 'lens' && layer.lens) {
      const cx = w / 2;
      const cy = h / 2;
      const rad = Math.min(w, h) * 0.45;
      const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, rad);
      g.addColorStop(0, `hsla(${layer.lens.hue}, 95%, 88%, ${layer.lens.intensity})`);
      g.addColorStop(0.25, `hsla(${layer.lens.hue}, 90%, 62%, ${layer.lens.intensity * 0.55})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      // Anamorphic streak
      const streakW = w * (0.4 + layer.lens.anamorphic * 0.5);
      const sg = ctx.createLinearGradient(cx - streakW / 2, cy, cx + streakW / 2, cy);
      sg.addColorStop(0, 'rgba(0,0,0,0)');
      sg.addColorStop(0.5, `hsla(${layer.lens.hue}, 100%, 72%, ${layer.lens.intensity * 0.7})`);
      sg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = sg;
      ctx.fillRect(cx - streakW / 2, cy - 8, streakW, 16);
      return;
    }

    if (layer.type === 'expression') {
      const val = evaluateExpression(layer.expressionCode || 'Math.sin(time * 2) * 80', {
        time,
        value: 0,
        index: layerIndex,
        duration: comp.duration,
        fps: comp.fps,
        thisLayer: {
          name: layer.name,
          index: layerIndex,
          inTime: layer.inTime,
          outTime: layer.outTime,
          opacity: layer.opacity,
          rotation: layer.transform.rotation,
          x: layer.transform.x,
          y: layer.transform.y,
          scaleX: layer.transform.scaleX,
          scaleY: layer.transform.scaleY,
        },
      }).value;
      ctx.save();
      ctx.translate(w / 2, h / 2);
      ctx.strokeStyle = '#3DE0FF';
      ctx.lineWidth = 4;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 + time;
        const r = Math.abs(val) + 60 + i * 8;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 30, Math.sin(a) * 30, Math.max(8, r * 0.4), 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    if (layer.type === 'image' && layer.mediaId) {
      const img = media.images.get(layer.mediaId);
      if (img) {
        const iw = 'naturalWidth' in img ? img.naturalWidth || img.width : img.width;
        const ih = 'naturalHeight' in img ? img.naturalHeight || img.height : img.height;
        if (iw > 0 && ih > 0) {
          const fit = Math.min((w * 0.85) / iw, (h * 0.85) / ih);
          const dw = iw * fit;
          const dh = ih * fit;
          ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
        }
      }
      return;
    }

    if (layer.type === 'video' && layer.mediaId) {
      const vid = media.videos.get(layer.mediaId);
      if (vid && vid.readyState >= 2 && vid.videoWidth > 0) {
        const fit = Math.min((w * 0.95) / vid.videoWidth, (h * 0.95) / vid.videoHeight);
        const dw = vid.videoWidth * fit;
        const dh = vid.videoHeight * fit;
        ctx.drawImage(vid, (w - dw) / 2, (h - dh) / 2, dw, dh);
      } else {
        ctx.fillStyle = 'rgba(124,92,255,0.22)';
        ctx.fillRect(w * 0.15, h * 0.25, w * 0.7, h * 0.5);
      }
      return;
    }

    if (layer.type === 'shape' || layer.type === 'vector') {
      ctx.save();
      ctx.translate(w / 2, h / 2);
      this.drawShapeToContext(ctx, layer, time, comp);
      ctx.restore();
      return;
    }

    if (layer.type === 'text') {
      ctx.save();
      ctx.translate(w / 2, h / 2);
      this.drawTextToContext(ctx, layer, time);
      ctx.restore();
    }
  }

  private applyLayerMasks(ctx: CanvasRenderingContext2D, layer: Layer, w: number, h: number, media: MediaSourceMap) {
    if (layer.masks.length === 0) return;

    this.maskCanvas.width = w;
    this.maskCanvas.height = h;
    const mctx = this.maskCtx;
    mctx.clearRect(0, 0, w, h);

    for (const mask of layer.masks) {
      mctx.save();
      if (mask.mode === 'subtract') {
        mctx.globalCompositeOperation = 'destination-out';
      } else if (mask.mode === 'intersect') {
        mctx.globalCompositeOperation = 'source-in';
      } else {
        mctx.globalCompositeOperation = 'source-over';
      }
      mctx.globalAlpha = Math.max(0, Math.min(1, mask.opacity / 100));
      if (mask.feather > 0) {
        mctx.filter = `blur(${mask.feather}px)`;
      }

      if (mask.cutoutImageDataUrl) {
        const img = media.images.get(`mask_${mask.id}`);
        if (img) {
          mctx.drawImage(img, 0, 0, w, h);
        }
      } else {
        mctx.translate(mask.x, mask.y);
        mctx.rotate((mask.rotation * Math.PI) / 180);
        mctx.beginPath();
        const mw = Math.max(8, mask.width + mask.expansion * 2);
        const mh = Math.max(8, mask.height + mask.expansion * 2);
        if (mask.shape === 'oval') {
          mctx.ellipse(0, 0, mw / 2, mh / 2, 0, 0, Math.PI * 2);
        } else if (mask.shape === 'freePath' && mask.points.length >= 3) {
          mctx.moveTo(mask.points[0].x, mask.points[0].y);
          for (let i = 1; i < mask.points.length; i++) {
            mctx.lineTo(mask.points[i].x, mask.points[i].y);
          }
          mctx.closePath();
        } else {
          mctx.rect(-mw / 2, -mh / 2, mw, mh);
        }
        mctx.fillStyle = '#ffffff';
        mctx.fill();
      }
      mctx.restore();
    }

    if (layer.masks.some((m) => m.invert)) {
      mctx.save();
      mctx.globalCompositeOperation = 'xor';
      mctx.fillStyle = '#ffffff';
      mctx.fillRect(0, 0, w, h);
      mctx.restore();
    }

    ctx.save();
    ctx.globalCompositeOperation = 'destination-in';
    ctx.drawImage(this.maskCanvas, 0, 0);
    ctx.restore();
  }

  public renderFrame(
    targetCanvas: HTMLCanvasElement,
    comp: Composition,
    time: number,
    media: MediaSourceMap,
    scaleFactor = 1
  ): void {
    const rw = Math.max(64, Math.round(comp.width * scaleFactor));
    const rh = Math.max(64, Math.round(comp.height * scaleFactor));

    if (targetCanvas.width !== rw || targetCanvas.height !== rh) {
      targetCanvas.width = rw;
      targetCanvas.height = rh;
    }

    const outCtx = targetCanvas.getContext('2d');
    if (!outCtx) return;

    this.scratch2D.width = rw;
    this.scratch2D.height = rh;
    const sctx = this.scratchCtx;
    sctx.clearRect(0, 0, rw, rh);

    if (comp.background && comp.background !== 'transparent') {
      sctx.fillStyle = comp.background;
      sctx.fillRect(0, 0, rw, rh);
    }

    // Active 3D camera layer if present
    const activeCamera = comp.layers.find(
      (l) => l.type === 'camera' && l.visible && time >= l.inTime && time <= l.outTime
    );
    const camZoom = activeCamera?.camera?.zoom ?? 1;
    const camX = activeCamera ? activeCamera.transform.x - comp.width / 2 : 0;
    const camY = activeCamera ? activeCamera.transform.y - comp.height / 2 : 0;
    const camRot = activeCamera ? activeCamera.transform.rotation : 0;

    const hasSolo = comp.layers.some((l) => l.solo);

    this.layerCanvas.width = rw;
    this.layerCanvas.height = rh;

    for (let i = 0; i < comp.layers.length; i++) {
      const layer = comp.layers[i];
      if (!layer.visible || layer.type === 'audio' || layer.type === 'camera' || layer.type === 'group') {
        continue;
      }
      if (hasSolo && !layer.solo) continue;
      if (time < layer.inTime || time > layer.outTime) continue;

      // Adjustment layer applies its GLSL effect stack to everything below
      if (layer.type === 'adjustment') {
        if (layer.effects.some((e) => e.enabled)) {
          const processed = this.applyEffectStackGPU(this.scratch2D, layer.effects, time, 0.5);
          sctx.clearRect(0, 0, rw, rh);
          sctx.drawImage(processed, 0, 0, rw, rh);
        }
        continue;
      }

      const samples = layer.motionBlur ? Math.min(4, Math.max(1, layer.motionBlurSamples)) : 1;
      const shutterDt = layer.motionBlur ? (layer.shutterAngle / 360) / comp.fps : 0;

      for (let sub = 0; sub < samples; sub++) {
        const sampleTime = samples > 1 ? time - shutterDt * (sub / samples) : time;
        const { transform, opacity } = resolveLayerTransform(layer, i, sampleTime, comp);
        if (opacity <= 0.1) continue;

        const lctx = this.layerCtx;
        lctx.clearRect(0, 0, rw, rh);
        lctx.save();
        lctx.scale(scaleFactor, scaleFactor);

        // Apply parent group transform if nested
        if (layer.parentGroupId) {
          const parent = comp.layers.find((g) => g.id === layer.parentGroupId);
          if (parent) {
            if (!parent.visible) {
              lctx.restore();
              continue;
            }
            const pt = resolveLayerTransform(parent, i, sampleTime, comp).transform;
            lctx.translate(pt.x, pt.y);
            lctx.rotate((pt.rotation * Math.PI) / 180);
            lctx.scale(pt.scaleX, pt.scaleY);
            lctx.translate(-comp.width / 2, -comp.height / 2);
          }
        }

        // Apply 3D camera transform
        if (activeCamera) {
          lctx.translate(comp.width / 2, comp.height / 2);
          lctx.scale(camZoom, camZoom);
          lctx.rotate((-camRot * Math.PI) / 180);
          lctx.translate(-comp.width / 2 - camX, -comp.height / 2 - camY);
        }

        // Layer Transform around pivot
        lctx.translate(transform.x, transform.y);
        lctx.rotate((transform.rotation * Math.PI) / 180);
        lctx.scale(
          transform.scaleX * (transform.flipX ? -1 : 1),
          transform.scaleY * (transform.flipY ? -1 : 1)
        );
        lctx.translate(-comp.width / 2 - transform.pivotX, -comp.height / 2 - transform.pivotY);

        this.drawLayerContent(lctx, layer, comp.width, comp.height, sampleTime, comp, media, i);
        lctx.restore();

        // Masks
        this.applyLayerMasks(lctx, layer, rw, rh, media);

        // Track Matte from layer directly above (next index in top-to-bottom stack)
        if (layer.trackMatteMode !== 'none' && i + 1 < comp.layers.length) {
          const matteLayer = comp.layers[i + 1];
          this.maskCanvas.width = rw;
          this.maskCanvas.height = rh;
          this.maskCtx.clearRect(0, 0, rw, rh);
          this.maskCtx.save();
          this.maskCtx.scale(scaleFactor, scaleFactor);
          const mt = resolveLayerTransform(matteLayer, i + 1, sampleTime, comp).transform;
          this.maskCtx.translate(mt.x, mt.y);
          this.maskCtx.rotate((mt.rotation * Math.PI) / 180);
          this.maskCtx.scale(mt.scaleX, mt.scaleY);
          this.maskCtx.translate(-comp.width / 2, -comp.height / 2);
          this.drawLayerContent(this.maskCtx, matteLayer, comp.width, comp.height, sampleTime, comp, media, i + 1);
          this.maskCtx.restore();

          lctx.save();
          lctx.globalCompositeOperation =
            layer.trackMatteMode.includes('Inverted') ? 'destination-out' : 'destination-in';
          lctx.drawImage(this.maskCanvas, 0, 0);
          lctx.restore();
        }

        const audioLevel = layer.mediaId ? media.audioLevels.get(layer.mediaId) ?? 0.65 : 0.65;
        const effected = this.applyEffectStackGPU(this.layerCanvas, layer.effects, sampleTime, audioLevel);

        sctx.save();
        sctx.globalAlpha = (opacity / 100) * (layer.blendStrength / 100) / samples;
        sctx.globalCompositeOperation = toCanvasCompositeOp(layer.blendMode);
        sctx.drawImage(effected, 0, 0, rw, rh);
        sctx.restore();
      }
    }

    outCtx.clearRect(0, 0, rw, rh);
    outCtx.drawImage(this.scratch2D, 0, 0);
  }

  public renderPresetThumbnail(preset: EffectPreset, targetCanvas: HTMLCanvasElement): void {
    const w = 96;
    const h = 64;
    targetCanvas.width = w;
    targetCanvas.height = h;
    const src = document.createElement('canvas');
    src.width = w;
    src.height = h;
    const ctx = src.getContext('2d')!;
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#181430');
    g.addColorStop(0.5, '#7C5CFF');
    g.addColorStop(1, '#3DE0FF');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.5, 16, 0, Math.PI * 2);
    ctx.fill();

    const fx: EffectInstance = {
      id: 'preview',
      baseEffectId: preset.baseEffectId,
      presetName: preset.name,
      enabled: true,
      mix: 100,
      effectOnly: false,
      params: preset.params,
    };
    const out = this.applyEffectStackGPU(src, [fx], 1.2, 0.75);
    const tctx = targetCanvas.getContext('2d')!;
    tctx.clearRect(0, 0, w, h);
    tctx.drawImage(out, 0, 0, w, h);
  }
}
