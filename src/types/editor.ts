export type LayerType =
  | 'video'
  | 'image'
  | 'audio'
  | 'text'
  | 'shape'
  | 'solid'
  | 'gradient'
  | 'adjustment'
  | 'group'
  | 'camera'
  | 'expression'
  | 'lens'
  | 'vector';

export type BlendMode =
  | 'normal'
  | 'darken'
  | 'multiply'
  | 'colorBurn'
  | 'linearBurn'
  | 'lighten'
  | 'screen'
  | 'colorDodge'
  | 'linearDodge'
  | 'overlay'
  | 'softLight'
  | 'hardLight'
  | 'difference'
  | 'exclusion'
  | 'hue'
  | 'saturation'
  | 'color'
  | 'luminosity'
  | 'brightest'
  | 'darkest';

export type EasingType =
  | 'linear'
  | 'ease'
  | 'easeIn'
  | 'easeOut'
  | 'easeInOut'
  | 'overshoot'
  | 'bounce'
  | 'elastic'
  | 'step'
  | 'bezier';

export type LoopMode = 'none' | 'loop' | 'pingPong' | 'offset';

export interface BezierHandles {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface Keyframe {
  id: string;
  time: number; // seconds relative to composition start
  value: number;
  easing: EasingType;
  bezier?: BezierHandles;
}

export type KeyframeStore = Record<string, Keyframe[]>;

export interface Transform {
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
  linkScale: boolean;
  rotation: number; // degrees
  pivotX: number;
  pivotY: number;
  flipX: boolean;
  flipY: boolean;
}

export type ShapeKind =
  | 'oval'
  | 'rect'
  | 'roundedRect'
  | 'polygon'
  | 'star'
  | 'hexagon'
  | 'octagon'
  | 'parallelogram'
  | 'line'
  | 'bezier';

export interface VectorPoint {
  id: string;
  x: number;
  y: number;
  inX: number;
  inY: number;
  outX: number;
  outY: number;
  corner: boolean;
}

export interface ShapeData {
  kind: ShapeKind;
  width: number;
  height: number;
  cornerRadius: number;
  sides: number;
  innerRadius: number; // 0..1 for star
  fillMode: 'solid' | 'linearGradient' | 'radialGradient' | 'none';
  fillColor: string;
  fillColor2: string;
  strokeEnabled: boolean;
  strokeColor: string;
  strokeWidth: number;
  strokeCap: 'round' | 'butt' | 'square';
  strokeJoin: 'round' | 'miter' | 'bevel';
  strokeMiter: number;
  strokeDash: number;
  trimStart: number; // 0..100
  trimEnd: number; // 0..100
  trimOffset: number; // degrees
  closed: boolean;
  points: VectorPoint[];
}

export interface TextData {
  content: string;
  fontFamily: string;
  fontWeight: number;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  lineThrough: boolean;
  fontSize: number;
  tracking: number;
  lineHeight: number;
  align: 'left' | 'center' | 'right';
  rtl: boolean;
  fillType: 'solid' | 'gradient';
  fillColor: string;
  fillColor2: string;
  strokeEnabled: boolean;
  strokeColor: string;
  strokeWidth: number;
  shadowEnabled: boolean;
  shadowColor: string;
  shadowBlur: number;
  shadowOffsetX: number;
  shadowOffsetY: number;
  glowEnabled: boolean;
  glowColor: string;
  glowSize: number;
  bgBoxEnabled: boolean;
  bgBoxColor: string;
  bgBoxPadding: number;
  bgBoxRadius: number;
  curveRadius: number; // 0 = straight, +/- = curved arc
}

export type AnimatorPresetType =
  | 'fade'
  | 'slide'
  | 'scalePop'
  | 'typewriter'
  | 'wave'
  | 'shake'
  | 'spin';

export interface AnimatorItem {
  id: string;
  type: AnimatorPresetType;
  enabled: boolean;
  offset: number; // seconds
  stagger: number; // 0..1
  rangeStart: number; // 0..100
  rangeEnd: number; // 0..100
  intensity: number; // 0..2
}

export interface MaskItem {
  id: string;
  name: string;
  shape: 'rectangle' | 'oval' | 'freePath';
  mode: 'add' | 'subtract' | 'intersect';
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  feather: number;
  opacity: number;
  expansion: number;
  invert: boolean;
  points: VectorPoint[];
  cutoutImageDataUrl?: string; // Magic Touch rotoscope matte
}

export type EffectCategory =
  | 'Blur'
  | 'Colour'
  | 'Light & Glow'
  | 'Distort'
  | 'Glitch & Retro'
  | 'Stylise'
  | 'Time & Motion'
  | 'Matte & Keying'
  | 'Transitions'
  | 'Generators';

export interface EffectParamDef {
  key: string;
  label: string;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
  unit?: string;
}

export interface BaseEffectDef {
  id: string;
  name: string;
  category: EffectCategory;
  shaderOp: string;
  params: EffectParamDef[];
}

export interface EffectPreset {
  id: string;
  name: string;
  baseEffectId: string;
  category: EffectCategory;
  params: Record<string, number>;
  tags: string[];
}

export interface EffectInstance {
  id: string;
  baseEffectId: string;
  presetName: string;
  enabled: boolean;
  mix: number; // 0..100 ("Mix with original")
  effectOnly: boolean;
  params: Record<string, number>;
}

export interface ExpressionBinding {
  id: string;
  propertyPath: string;
  code: string;
  enabled: boolean;
  lastError?: string | null;
}

export interface AudioData {
  volume: number; // 0..2
  muted: boolean;
  fadeIn: number;
  fadeOut: number;
  offsetMs: number;
  waveformPeaks: number[];
}

export interface CameraData {
  z: number;
  zoom: number;
  fov: number;
  tiltX: number;
  tiltY: number;
}

export interface LensData {
  intensity: number;
  anamorphic: number;
  hue: number;
  bokehSize: number;
  rays: number;
}

export interface SolidGradientData {
  color: string;
  color2: string;
  gradientType: 'linear' | 'radial';
  angle: number;
}

export interface Layer {
  id: string;
  name: string;
  type: LayerType;
  inTime: number;
  outTime: number;
  startOffset: number;
  parentGroupId: string | null;
  groupCollapsed?: boolean;
  visible: boolean;
  locked: boolean;
  solo: boolean;
  blendMode: BlendMode;
  blendStrength: number; // 0..100
  opacity: number; // 0..100
  fadeIn: number; // seconds
  fadeOut: number; // seconds
  motionBlur: boolean;
  shutterAngle: number; // 0..360
  motionBlurSamples: number;
  trackMatteMode: 'none' | 'alpha' | 'alphaInverted' | 'luma' | 'lumaInverted';
  transform: Transform;
  keyframes: KeyframeStore;
  loopMode: LoopMode;
  effects: EffectInstance[];
  masks: MaskItem[];
  expressions: ExpressionBinding[];
  animators: AnimatorItem[];
  mediaId?: string;
  mediaName?: string;
  shape?: ShapeData;
  text?: TextData;
  audio?: AudioData;
  solid?: SolidGradientData;
  camera?: CameraData;
  lens?: LensData;
  expressionCode?: string;
  colorTag: string;
}

export interface TimelineMarker {
  id: string;
  time: number;
  label: string;
  color: string;
  isBeat?: boolean;
}

export interface Composition {
  id: string;
  name: string;
  width: number;
  height: number;
  fps: 24 | 30 | 60;
  duration: number;
  background: string;
  layers: Layer[];
  markers: TimelineMarker[];
}

export interface Project {
  id: string;
  schemaVersion: number;
  name: string;
  createdAt: number;
  updatedAt: number;
  thumbnailDataUrl?: string;
  activeCompositionId: string;
  compositions: Composition[];
  cloudSyncedAt?: number;
}

export interface MediaAsset {
  id: string;
  name: string;
  kind: 'image' | 'video' | 'audio';
  mimeType: string;
  size: number;
  duration?: number;
  width?: number;
  height?: number;
  thumbnailDataUrl?: string;
  proxyReady?: boolean;
  missing?: boolean;
  createdAt: number;
}

export type PreviewQuality = 'full' | 'half' | 'quarter';
export type ThemeMode = 'dark' | 'light';
export type SupportedLanguage = 'en' | 'ur' | 'hi' | 'ar' | 'es' | 'pt' | 'id' | 'tr';

export interface AppSettings {
  theme: ThemeMode;
  language: SupportedLanguage;
  defaultWidth: number;
  defaultHeight: number;
  defaultFps: 24 | 30 | 60;
  previewQuality: PreviewQuality;
  autosaveSeconds: number;
  haptics: boolean;
  showGrid: boolean;
  showSafeZones: boolean;
  autoCloudSync: boolean;
}
