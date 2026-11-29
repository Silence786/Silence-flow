import {
  BlendMode,
  Composition,
  Layer,
  LayerType,
  Project,
  ShapeData,
  ShapeKind,
  TextData,
  Transform,
} from '../types/editor';

export const CURRENT_SCHEMA_VERSION = 2;

export function uid(prefix = 'id'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-4)}`;
}

export function createDefaultTransform(cx = 540, cy = 960): Transform {
  return {
    x: cx,
    y: cy,
    scaleX: 1,
    scaleY: 1,
    linkScale: true,
    rotation: 0,
    pivotX: 0,
    pivotY: 0,
    flipX: false,
    flipY: false,
  };
}

export function createDefaultShape(kind: ShapeKind = 'roundedRect'): ShapeData {
  return {
    kind,
    width: 340,
    height: 340,
    cornerRadius: 48,
    sides: kind === 'hexagon' ? 6 : kind === 'octagon' ? 8 : 5,
    innerRadius: 0.45,
    fillMode: 'linearGradient',
    fillColor: '#7C5CFF',
    fillColor2: '#3DE0FF',
    strokeEnabled: true,
    strokeColor: '#FFFFFF',
    strokeWidth: 4,
    strokeCap: 'round',
    strokeJoin: 'round',
    strokeMiter: 4,
    strokeDash: 0,
    trimStart: 0,
    trimEnd: 100,
    trimOffset: 0,
    closed: kind !== 'line' && kind !== 'bezier',
    points:
      kind === 'bezier'
        ? [
            { id: 'p1', x: -160, y: 40, inX: -40, inY: 0, outX: 40, outY: -90, corner: false },
            { id: 'p2', x: 0, y: -110, inX: -60, inY: 0, outX: 60, outY: 0, corner: false },
            { id: 'p3', x: 160, y: 40, inX: -40, inY: -90, outX: 40, outY: 0, corner: false },
          ]
        : [],
  };
}

export function createDefaultText(content = 'SilenceFlow'): TextData {
  return {
    content,
    fontFamily: 'Plus Jakarta Sans',
    fontWeight: 700,
    bold: true,
    italic: false,
    underline: false,
    lineThrough: false,
    fontSize: 78,
    tracking: 0,
    lineHeight: 1.15,
    align: 'center',
    rtl: false,
    fillType: 'solid',
    fillColor: '#EDEDF5',
    fillColor2: '#3DE0FF',
    strokeEnabled: false,
    strokeColor: '#07070A',
    strokeWidth: 4,
    shadowEnabled: true,
    shadowColor: 'rgba(0,0,0,0.6)',
    shadowBlur: 18,
    shadowOffsetX: 0,
    shadowOffsetY: 8,
    glowEnabled: false,
    glowColor: '#7C5CFF',
    glowSize: 22,
    bgBoxEnabled: false,
    bgBoxColor: 'rgba(124,92,255,0.22)',
    bgBoxPadding: 24,
    bgBoxRadius: 20,
    curveRadius: 0,
  };
}

const LAYER_COLORS: Record<LayerType, string> = {
  video: '#7C5CFF',
  image: '#3DE0FF',
  audio: '#10B981',
  text: '#F59E0B',
  shape: '#EC4899',
  solid: '#6366F1',
  gradient: '#8B5CF6',
  adjustment: '#A855F7',
  group: '#64748B',
  camera: '#0EA5E9',
  expression: '#22D3EE',
  lens: '#FBBF24',
  vector: '#F43F5E',
};

export function createLayer(
  type: LayerType,
  comp: { width: number; height: number; duration: number },
  overrides: Partial<Layer> = {}
): Layer {
  const cx = comp.width / 2;
  const cy = comp.height / 2;
  const baseNames: Record<LayerType, string> = {
    video: 'Video Clip',
    image: 'Image Layer',
    audio: 'Audio Track',
    text: 'Title Text',
    shape: 'Shape Layer',
    solid: 'Solid Matte',
    gradient: 'Gradient Backdrop',
    adjustment: 'Adjustment Layer',
    group: 'Group Folder',
    camera: '3D Camera',
    expression: 'Expression Canvas',
    lens: 'Anamorphic Lens',
    vector: 'Vector Path',
  };

  const layer: Layer = {
    id: uid('lyr'),
    name: overrides.name ?? baseNames[type],
    type,
    inTime: 0,
    outTime: comp.duration,
    startOffset: 0,
    parentGroupId: null,
    groupCollapsed: false,
    visible: true,
    locked: false,
    solo: false,
    blendMode: (overrides.blendMode ?? (type === 'lens' ? 'screen' : 'normal')) as BlendMode,
    blendStrength: 100,
    opacity: 100,
    fadeIn: 0,
    fadeOut: 0,
    motionBlur: false,
    shutterAngle: 180,
    motionBlurSamples: 8,
    trackMatteMode: 'none',
    transform: createDefaultTransform(cx, cy),
    keyframes: {},
    loopMode: 'none',
    effects: [],
    masks: [],
    expressions: [],
    animators: [],
    colorTag: LAYER_COLORS[type],
    ...overrides,
  };

  if (type === 'shape' && !layer.shape) {
    layer.shape = createDefaultShape('star');
  }
  if (type === 'vector' && !layer.shape) {
    layer.shape = createDefaultShape('bezier');
  }
  if (type === 'text' && !layer.text) {
    layer.text = createDefaultText();
  }
  if ((type === 'solid' || type === 'gradient') && !layer.solid) {
    layer.solid = {
      color: type === 'solid' ? '#141326' : '#0B0B18',
      color2: '#7C5CFF',
      gradientType: 'linear',
      angle: 135,
    };
  }
  if (type === 'audio' && !layer.audio) {
    layer.audio = {
      volume: 1,
      muted: false,
      fadeIn: 0.25,
      fadeOut: 0.4,
      offsetMs: 0,
      waveformPeaks: Array.from({ length: 64 }, (_, i) => 0.25 + 0.65 * Math.abs(Math.sin(i * 0.45))),
    };
  }
  if (type === 'camera' && !layer.camera) {
    layer.camera = { z: 0, zoom: 1, fov: 50, tiltX: 0, tiltY: 0 };
  }
  if (type === 'lens' && !layer.lens) {
    layer.lens = { intensity: 0.85, anamorphic: 0.6, hue: 258, bokehSize: 28, rays: 8 };
  }
  if (type === 'expression' && !layer.expressionCode) {
    layer.expressionCode = 'Math.sin(time * 2.5) * 45';
  }

  return layer;
}

export function createProject(opts: {
  name: string;
  width: number;
  height: number;
  fps: 24 | 30 | 60;
  background: string;
  duration?: number;
}): Project {
  const now = Date.now();
  const compId = uid('comp');
  const duration = opts.duration ?? 6;
  const comp: Composition = {
    id: compId,
    name: 'Main Comp',
    width: opts.width,
    height: opts.height,
    fps: opts.fps,
    duration,
    background: opts.background,
    layers: [],
    markers: [],
  };
  return {
    id: uid('proj'),
    schemaVersion: CURRENT_SCHEMA_VERSION,
    name: opts.name.trim() || 'Untitled Motion',
    createdAt: now,
    updatedAt: now,
    activeCompositionId: compId,
    compositions: [comp],
  };
}

export function createSampleStudioProject(): Project {
  const proj = createProject({
    name: 'Nocturne Kinetic Reel',
    width: 1080,
    height: 1920,
    fps: 30,
    background: '#07070A',
    duration: 6,
  });
  const comp = proj.compositions[0];

  const bgGradient = createLayer('gradient', comp, {
    name: 'Twilight Backdrop',
    solid: { color: '#090915', color2: '#23164B', gradientType: 'radial', angle: 135 },
  });

  const lensLayer = createLayer('lens', comp, {
    name: 'Violet Anamorphic Flare',
    blendMode: 'screen',
    opacity: 82,
    transform: { ...createDefaultTransform(540, 620), scaleX: 1.2, scaleY: 1.2 },
    keyframes: {
      'transform.x': [
        { id: uid('kf'), time: 0, value: 380, easing: 'easeInOut' },
        { id: uid('kf'), time: 3, value: 700, easing: 'easeInOut' },
        { id: uid('kf'), time: 6, value: 380, easing: 'linear' },
      ],
    },
  });

  const emblemShape = createLayer('shape', comp, {
    name: 'Orbital Star Ring',
    shape: {
      ...createDefaultShape('star'),
      width: 420,
      height: 420,
      fillMode: 'none',
      strokeEnabled: true,
      strokeColor: '#3DE0FF',
      strokeWidth: 8,
      trimStart: 0,
      trimEnd: 100,
    },
    transform: { ...createDefaultTransform(540, 880) },
    keyframes: {
      'transform.rotation': [
        { id: uid('kf'), time: 0, value: 0, easing: 'easeInOut' },
        { id: uid('kf'), time: 6, value: 180, easing: 'linear' },
      ],
      'shape.trimEnd': [
        { id: uid('kf'), time: 0, value: 58, easing: 'easeOut' },
        { id: uid('kf'), time: 1.6, value: 100, easing: 'linear' },
      ],
    },
  });

  const titleLayer = createLayer('text', comp, {
    name: 'Hero Title',
    text: {
      ...createDefaultText('SILENCEFLOW'),
      fontSize: 88,
      tracking: 8,
      fillType: 'gradient',
      fillColor: '#FFFFFF',
      fillColor2: '#3DE0FF',
      glowEnabled: true,
      glowColor: '#7C5CFF',
      glowSize: 24,
    },
    transform: { ...createDefaultTransform(540, 1210) },
    fadeIn: 0,
    keyframes: {
      opacity: [
        { id: uid('kf'), time: 0, value: 75, easing: 'easeOut' },
        { id: uid('kf'), time: 0.55, value: 100, easing: 'linear' },
      ],
      'transform.scaleX': [
        { id: uid('kf'), time: 0, value: 0.84, easing: 'overshoot' },
        { id: uid('kf'), time: 1.1, value: 1, easing: 'linear' },
      ],
      'transform.scaleY': [
        { id: uid('kf'), time: 0, value: 0.84, easing: 'overshoot' },
        { id: uid('kf'), time: 1.1, value: 1, easing: 'linear' },
      ],
    },
  });

  const subtitleLayer = createLayer('text', comp, {
    name: 'Studio Subtitle',
    text: {
      ...createDefaultText('KEYFRAME MOTION STUDIO'),
      fontSize: 30,
      fontWeight: 500,
      bold: false,
      tracking: 10,
      fillType: 'solid',
      fillColor: '#A6F4FF',
      glowEnabled: false,
    },
    transform: { ...createDefaultTransform(540, 1310) },
    opacity: 85,
  });

  comp.layers = [bgGradient, lensLayer, emblemShape, titleLayer, subtitleLayer];
  comp.markers = [
    { id: uid('mk'), time: 0.6, label: 'Title Hit', color: '#3DE0FF' },
    { id: uid('mk'), time: 3.0, label: 'Mid Peak', color: '#7C5CFF' },
  ];
  return proj;
}

export function serializeProjectFile(project: Project): string {
  return JSON.stringify(
    {
      format: 'silenceflow.project',
      schemaVersion: CURRENT_SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      project,
    },
    null,
    2
  );
}

export function migrateAndParseProjectFile(rawJson: string): Project {
  const parsed = JSON.parse(rawJson);
  const candidate = parsed?.project ?? parsed;
  if (!candidate || typeof candidate !== 'object' || !Array.isArray(candidate.compositions)) {
    throw new Error('Invalid SilenceFlow project file structure.');
  }

  const version = Number(candidate.schemaVersion ?? parsed?.schemaVersion ?? 1);
  const compositions: Composition[] = candidate.compositions.map((c: Partial<Composition>) => ({
    id: c.id || uid('comp'),
    name: c.name || 'Main Comp',
    width: Math.max(64, Math.min(4096, Number(c.width || 1080))),
    height: Math.max(64, Math.min(4096, Number(c.height || 1920))),
    fps: ([24, 30, 60].includes(Number(c.fps)) ? Number(c.fps) : 30) as 24 | 30 | 60,
    duration: Math.max(0.5, Number(c.duration || 6)),
    background: c.background || '#07070A',
    markers: Array.isArray(c.markers) ? c.markers : [],
    layers: Array.isArray(c.layers)
      ? c.layers.map((l: Partial<Layer>) => ({
          ...createLayer((l.type as LayerType) || 'solid', {
            width: Number(c.width || 1080),
            height: Number(c.height || 1920),
            duration: Number(c.duration || 6),
          }),
          ...l,
          // V1 -> V2 migration defaults
          shutterAngle: l.shutterAngle ?? 180,
          motionBlurSamples: l.motionBlurSamples ?? 8,
          blendStrength: l.blendStrength ?? 100,
          animators: Array.isArray(l.animators) ? l.animators : [],
          expressions: Array.isArray(l.expressions) ? l.expressions : [],
          masks: Array.isArray(l.masks) ? l.masks : [],
          effects: Array.isArray(l.effects) ? l.effects : [],
          keyframes: l.keyframes ?? {},
        }))
      : [],
  }));

  return {
    id: candidate.id || uid('proj'),
    schemaVersion: Math.max(CURRENT_SCHEMA_VERSION, version),
    name: String(candidate.name || 'Imported Project'),
    createdAt: Number(candidate.createdAt || Date.now()),
    updatedAt: Date.now(),
    thumbnailDataUrl: candidate.thumbnailDataUrl,
    activeCompositionId: candidate.activeCompositionId || compositions[0]?.id,
    compositions,
  };
}
