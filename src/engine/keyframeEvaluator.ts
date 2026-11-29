import { BezierHandles, EasingType, Keyframe, LoopMode } from '../types/editor';

export const EASING_PRESETS: Record<Exclude<EasingType, 'bezier' | 'step' | 'bounce' | 'elastic'>, BezierHandles> = {
  linear: { x1: 0, y1: 0, x2: 1, y2: 1 },
  ease: { x1: 0.25, y1: 0.1, x2: 0.25, y2: 1 },
  easeIn: { x1: 0.42, y1: 0, x2: 1, y2: 1 },
  easeOut: { x1: 0, y1: 0, x2: 0.58, y2: 1 },
  easeInOut: { x1: 0.42, y1: 0, x2: 0.58, y2: 1 },
  overshoot: { x1: 0.34, y1: 1.56, x2: 0.64, y2: 1 },
};

function sampleCubicBezier(t: number, p1: number, p2: number): number {
  const inv = 1 - t;
  return 3 * inv * inv * t * p1 + 3 * inv * t * t * p2 + t * t * t;
}

function sampleCubicBezierDerivative(t: number, p1: number, p2: number): number {
  const inv = 1 - t;
  return 3 * inv * inv * p1 + 6 * inv * t * (p2 - p1) + 3 * t * t * (1 - p2);
}

export function solveCubicBezier(x: number, handles: BezierHandles): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  let t = x;
  for (let i = 0; i < 6; i++) {
    const err = sampleCubicBezier(t, handles.x1, handles.x2) - x;
    if (Math.abs(err) < 1e-5) break;
    const deriv = sampleCubicBezierDerivative(t, handles.x1, handles.x2);
    if (Math.abs(deriv) < 1e-5) break;
    t -= err / deriv;
  }
  t = Math.max(0, Math.min(1, t));
  // Binary search fallback if Newton didn't converge cleanly
  let lo = 0;
  let hi = 1;
  const check = sampleCubicBezier(t, handles.x1, handles.x2);
  if (Math.abs(check - x) > 1e-3) {
    t = x;
    for (let i = 0; i < 12; i++) {
      const mid = (lo + hi) * 0.5;
      const val = sampleCubicBezier(mid, handles.x1, handles.x2);
      if (val < x) lo = mid;
      else hi = mid;
      t = mid;
    }
  }
  return sampleCubicBezier(t, handles.y1, handles.y2);
}

function easeBounceOut(t: number): number {
  const n1 = 7.5625;
  const d1 = 2.75;
  if (t < 1 / d1) return n1 * t * t;
  if (t < 2 / d1) {
    const u = t - 1.5 / d1;
    return n1 * u * u + 0.75;
  }
  if (t < 2.5 / d1) {
    const u = t - 2.25 / d1;
    return n1 * u * u + 0.9375;
  }
  const u = t - 2.625 / d1;
  return n1 * u * u + 0.984375;
}

function easeElasticOut(t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const c4 = (2 * Math.PI) / 3;
  return Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * c4) + 1;
}

export function applyEasing(t: number, easing: EasingType, bezier?: BezierHandles): number {
  const clamped = Math.max(0, Math.min(1, t));
  if (easing === 'linear') return clamped;
  if (easing === 'step') return clamped >= 1 ? 1 : 0;
  if (easing === 'bounce') return easeBounceOut(clamped);
  if (easing === 'elastic') return easeElasticOut(clamped);
  if (easing === 'bezier' && bezier) return solveCubicBezier(clamped, bezier);
  const preset = EASING_PRESETS[easing === 'bezier' ? 'easeInOut' : easing] ?? EASING_PRESETS.ease;
  return solveCubicBezier(clamped, preset);
}

export function sortKeyframes(keyframes: Keyframe[]): Keyframe[] {
  return [...keyframes].sort((a, b) => a.time - b.time);
}

export function mapLoopTime(
  time: number,
  firstTime: number,
  lastTime: number,
  loopMode: LoopMode
): { mappedTime: number; cycleIndex: number } {
  const span = lastTime - firstTime;
  if (loopMode === 'none' || span <= 1e-5 || time <= lastTime) {
    return { mappedTime: time, cycleIndex: 0 };
  }
  const elapsed = time - firstTime;
  const cycleIndex = Math.floor(elapsed / span);
  const remainder = elapsed - cycleIndex * span;

  if (loopMode === 'loop' || loopMode === 'offset') {
    return { mappedTime: firstTime + remainder, cycleIndex };
  }
  // pingPong
  const forward = cycleIndex % 2 === 0;
  return {
    mappedTime: forward ? firstTime + remainder : lastTime - remainder,
    cycleIndex,
  };
}

export function evaluateKeyframes(
  keyframes: Keyframe[] | undefined,
  time: number,
  defaultValue: number,
  loopMode: LoopMode = 'none'
): number {
  if (!keyframes || keyframes.length === 0) return defaultValue;
  const sorted = sortKeyframes(keyframes);
  if (sorted.length === 1) return sorted[0].value;

  const first = sorted[0];
  const last = sorted[sorted.length - 1];

  const { mappedTime, cycleIndex } = mapLoopTime(time, first.time, last.time, loopMode);

  if (mappedTime <= first.time) return first.value;
  if (mappedTime >= last.time) {
    if (loopMode === 'offset' && cycleIndex > 0) {
      return last.value + cycleIndex * (last.value - first.value);
    }
    return last.value;
  }

  for (let i = 0; i < sorted.length - 1; i++) {
    const k0 = sorted[i];
    const k1 = sorted[i + 1];
    if (mappedTime >= k0.time && mappedTime <= k1.time) {
      const dt = k1.time - k0.time;
      if (dt <= 1e-6) return k1.value;
      const progress = (mappedTime - k0.time) / dt;
      const eased = applyEasing(progress, k0.easing, k0.bezier);
      const val = k0.value + (k1.value - k0.value) * eased;
      if (loopMode === 'offset' && cycleIndex > 0) {
        return val + cycleIndex * (last.value - first.value);
      }
      return val;
    }
  }

  return last.value;
}

export function sampleSpeedGraph(
  keyframes: Keyframe[],
  startTime: number,
  endTime: number,
  samples = 64,
  loopMode: LoopMode = 'none'
): { time: number; value: number; speed: number }[] {
  const result: { time: number; value: number; speed: number }[] = [];
  const span = Math.max(0.01, endTime - startTime);
  const eps = span / (samples * 4);

  for (let i = 0; i <= samples; i++) {
    const t = startTime + (i / samples) * span;
    const v = evaluateKeyframes(keyframes, t, 0, loopMode);
    const vPrev = evaluateKeyframes(keyframes, Math.max(startTime, t - eps), 0, loopMode);
    const vNext = evaluateKeyframes(keyframes, Math.min(endTime, t + eps), 0, loopMode);
    const dt = Math.min(endTime, t + eps) - Math.max(startTime, t - eps);
    const speed = dt > 1e-6 ? Math.abs(vNext - vPrev) / dt : 0;
    result.push({ time: t, value: v, speed });
  }
  return result;
}
