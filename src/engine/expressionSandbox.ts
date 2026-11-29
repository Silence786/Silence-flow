import { Keyframe, LoopMode } from '../types/editor';
import { evaluateKeyframes, sortKeyframes } from './keyframeEvaluator';

export interface ExpressionContext {
  time: number;
  value: number;
  index: number;
  duration: number;
  fps: number;
  thisLayer: {
    name: string;
    index: number;
    inTime: number;
    outTime: number;
    opacity: number;
    rotation: number;
    x: number;
    y: number;
    scaleX: number;
    scaleY: number;
  };
  keyframes?: Keyframe[];
}

export interface ExpressionResult {
  value: number;
  error: string | null;
}

const FORBIDDEN_PATTERNS = [
  /\bwindow\b/,
  /\bdocument\b/,
  /\bglobalThis\b/,
  /\bself\b/,
  /\bfetch\b/,
  /\bXMLHttpRequest\b/,
  /\beval\b/,
  /\bFunction\b/,
  /\bimport\b/,
  /\brequire\b/,
  /\bprocess\b/,
  /\blocalStorage\b/,
  /\bsessionStorage\b/,
  /\bindexedDB\b/,
  /\bnavigator\b/,
  /\b__proto__\b/,
  /\bconstructor\b/,
];

function deterministicNoise(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return (x - Math.floor(x)) * 2 - 1;
}

function smoothNoise1D(x: number, seed: number): number {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  const a = deterministicNoise(i + seed * 17.3);
  const b = deterministicNoise(i + 1 + seed * 17.3);
  return a + (b - a) * u;
}

export function validateExpressionSyntax(code: string): string | null {
  const trimmed = code.trim();
  if (!trimmed) return null;
  for (const pattern of FORBIDDEN_PATTERNS) {
    if (pattern.test(trimmed)) {
      return `Disallowed identifier: ${pattern.source.replace(/\\b/g, '')}`;
    }
  }
  try {
    const body = trimmed.includes('return ') ? trimmed : `return (${trimmed});`;
    // Compile check inside restricted parameter signature
    new Function(
      'time',
      'value',
      'wiggle',
      'loopIn',
      'loopOut',
      'linear',
      'ease',
      'random',
      'clamp',
      'thisLayer',
      'index',
      'duration',
      'fps',
      body
    );
    return null;
  } catch (err) {
    return err instanceof Error ? err.message : 'Syntax error';
  }
}

export function evaluateExpression(code: string, ctx: ExpressionContext): ExpressionResult {
  const trimmed = code.trim();
  if (!trimmed) {
    return { value: ctx.value, error: null };
  }

  for (const pattern of FORBIDDEN_PATTERNS) {
    if (pattern.test(trimmed)) {
      return {
        value: ctx.value,
        error: `Blocked unsafe reference: ${pattern.source.replace(/\\b/g, '')}`,
      };
    }
  }

  const wiggle = (freq = 2, amp = 20): number => {
    const t = ctx.time * freq;
    return ctx.value + smoothNoise1D(t, ctx.index + 1) * amp;
  };

  const loopOut = (type: 'cycle' | 'pingpong' | 'offset' | 'continue' = 'cycle'): number => {
    const kfs = ctx.keyframes ? sortKeyframes(ctx.keyframes) : [];
    if (kfs.length < 2) return ctx.value;
    const modeMap: Record<string, LoopMode> = {
      cycle: 'loop',
      pingpong: 'pingPong',
      offset: 'offset',
      continue: 'none',
    };
    if (type === 'continue') {
      const last = kfs[kfs.length - 1];
      const prev = kfs[kfs.length - 2];
      if (ctx.time <= last.time) return ctx.value;
      const dt = Math.max(1e-4, last.time - prev.time);
      const slope = (last.value - prev.value) / dt;
      return last.value + slope * (ctx.time - last.time);
    }
    return evaluateKeyframes(kfs, ctx.time, ctx.value, modeMap[type] ?? 'loop');
  };

  const loopIn = (type: 'cycle' | 'pingpong' | 'offset' = 'cycle'): number => {
    const kfs = ctx.keyframes ? sortKeyframes(ctx.keyframes) : [];
    if (kfs.length < 2) return ctx.value;
    const first = kfs[0];
    const last = kfs[kfs.length - 1];
    if (ctx.time >= first.time) return ctx.value;
    const span = Math.max(1e-4, last.time - first.time);
    const backElapsed = first.time - ctx.time;
    const cycle = Math.floor(backElapsed / span);
    const rem = backElapsed - cycle * span;
    if (type === 'pingpong' && cycle % 2 === 0) {
      return evaluateKeyframes(kfs, first.time + rem, ctx.value, 'none');
    }
    const val = evaluateKeyframes(kfs, last.time - rem, ctx.value, 'none');
    if (type === 'offset') {
      return val - (cycle + 1) * (last.value - first.value);
    }
    return val;
  };

  const linear = (t: number, tMin = 0, tMax = 1, v1 = 0, v2 = 1): number => {
    if (Math.abs(tMax - tMin) < 1e-6) return v1;
    const p = Math.max(0, Math.min(1, (t - tMin) / (tMax - tMin)));
    return v1 + (v2 - v1) * p;
  };

  const ease = (t: number, tMin = 0, tMax = 1, v1 = 0, v2 = 1): number => {
    if (Math.abs(tMax - tMin) < 1e-6) return v1;
    const p = Math.max(0, Math.min(1, (t - tMin) / (tMax - tMin)));
    const s = p * p * (3 - 2 * p);
    return v1 + (v2 - v1) * s;
  };

  const random = (seed = 1, min = 0, max = 1): number => {
    const n = (deterministicNoise(seed + Math.floor(ctx.time * ctx.fps) * 0.13) + 1) * 0.5;
    return min + n * (max - min);
  };

  const clamp = (v: number, min: number, max: number): number => Math.max(min, Math.min(max, v));

  try {
    const body = trimmed.includes('return ') ? trimmed : `return (${trimmed});`;
    const fn = new Function(
      'time',
      'value',
      'wiggle',
      'loopIn',
      'loopOut',
      'linear',
      'ease',
      'random',
      'clamp',
      'thisLayer',
      'index',
      'duration',
      'fps',
      `"use strict";\n${body}`
    );

    const out = fn(
      ctx.time,
      ctx.value,
      wiggle,
      loopIn,
      loopOut,
      linear,
      ease,
      random,
      clamp,
      Object.freeze({ ...ctx.thisLayer }),
      ctx.index,
      ctx.duration,
      ctx.fps
    );

    if (typeof out !== 'number' || Number.isNaN(out) || !Number.isFinite(out)) {
      return { value: ctx.value, error: 'Expression must return a finite number' };
    }
    return { value: out, error: null };
  } catch (err) {
    return {
      value: ctx.value,
      error: err instanceof Error ? err.message : 'Expression evaluation failed',
    };
  }
}
