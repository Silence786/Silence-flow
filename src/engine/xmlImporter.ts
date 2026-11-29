import {
  Composition,
  EasingType,
  EffectInstance,
  Keyframe,
  KeyframeStore,
  Layer,
  LayerType,
  Project,
} from '../types/editor';
import { getBaseEffect, BASE_EFFECTS } from './effectsCatalog';
import { createLayer, createProject, uid } from './projectMigration';

export interface XmlNode {
  tag: string;
  attrs: Record<string, string>;
  children: XmlNode[];
  text: string;
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&amp;/g, '&');
}

function parseAttributes(attrString: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrRegex = /([a-zA-Z0-9_:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let match: RegExpExecArray | null;
  while ((match = attrRegex.exec(attrString)) !== null) {
    attrs[match[1]] = decodeXmlEntities(match[2] ?? match[3] ?? '');
  }
  return attrs;
}

/**
 * Lightweight, zero-dependency XML tree parser that works identically in Browser and Node.js.
 */
export function parseXmlTree(rawXml: string): XmlNode {
  const cleaned = rawXml
    .replace(/^\uFEFF/, '')
    .replace(/<\?[\s\S]*?\?>/g, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<!DOCTYPE[\s\S]*?>/gi, '')
    .trim();

  if (!cleaned || !cleaned.startsWith('<')) {
    throw new Error('Invalid XML file: missing root XML element.');
  }

  const stack: XmlNode[] = [];
  let root: XmlNode | null = null;
  let pos = 0;

  while (pos < cleaned.length) {
    const lt = cleaned.indexOf('<', pos);
    if (lt === -1) break;

    if (lt > pos && stack.length > 0) {
      const textSegment = cleaned.slice(pos, lt).trim();
      if (textSegment) {
        const current = stack[stack.length - 1];
        current.text = current.text
          ? `${current.text} ${decodeXmlEntities(textSegment)}`
          : decodeXmlEntities(textSegment);
      }
    }

    if (cleaned.startsWith('<![CDATA[', lt)) {
      const cdataEnd = cleaned.indexOf(']]>', lt + 9);
      if (cdataEnd === -1) {
        throw new Error('Malformed XML: unclosed CDATA section.');
      }
      if (stack.length > 0) {
        const cdataText = cleaned.slice(lt + 9, cdataEnd);
        const current = stack[stack.length - 1];
        current.text = current.text ? `${current.text}${cdataText}` : cdataText;
      }
      pos = cdataEnd + 3;
      continue;
    }

    const gt = findTagEnd(cleaned, lt + 1);
    if (gt === -1) {
      throw new Error('Malformed XML: unclosed tag bracket.');
    }

    const rawTag = cleaned.slice(lt + 1, gt).trim();
    pos = gt + 1;

    if (!rawTag) continue;

    if (rawTag.startsWith('/')) {
      const closeTag = rawTag.slice(1).trim().toLowerCase();
      if (stack.length === 0) {
        throw new Error(`Malformed XML: unexpected closing tag </${closeTag}>.`);
      }
      // Pop matching tag cleanly
      while (stack.length > 0) {
        const popped = stack.pop()!;
        if (popped.tag.toLowerCase() === closeTag) break;
      }
      continue;
    }

    const selfClosing = rawTag.endsWith('/');
    const body = selfClosing ? rawTag.slice(0, -1).trim() : rawTag;
    const spaceIdx = body.search(/\s/);
    const tag = (spaceIdx === -1 ? body : body.slice(0, spaceIdx)).trim();
    const attrPart = spaceIdx === -1 ? '' : body.slice(spaceIdx + 1);

    const node: XmlNode = {
      tag,
      attrs: parseAttributes(attrPart),
      children: [],
      text: '',
    };

    if (stack.length > 0) {
      stack[stack.length - 1].children.push(node);
    } else if (!root) {
      root = node;
    }

    if (!selfClosing) {
      stack.push(node);
    }
  }

  if (!root) {
    throw new Error('Invalid XML file: no root element parsed.');
  }

  return root;
}

function findTagEnd(str: string, start: number): number {
  let quote: '"' | "'" | null = null;
  for (let i = start; i < str.length; i++) {
    const ch = str[i];
    if (quote) {
      if (ch === quote) quote = null;
    } else {
      if (ch === '"' || ch === "'") quote = ch;
      else if (ch === '>') return i;
    }
  }
  return -1;
}

function findFirst(node: XmlNode, tagName: string): XmlNode | undefined {
  const lower = tagName.toLowerCase();
  if (node.tag.toLowerCase() === lower) return node;
  for (const child of node.children) {
    const hit = findFirst(child, tagName);
    if (hit) return hit;
  }
  return undefined;
}

function findAll(node: XmlNode, tagNames: string[]): XmlNode[] {
  const targets = new Set(tagNames.map((t) => t.toLowerCase()));
  const out: XmlNode[] = [];
  const walk = (n: XmlNode) => {
    if (targets.has(n.tag.toLowerCase())) out.push(n);
    for (const c of n.children) walk(c);
  };
  walk(node);
  return out;
}

function findEffectNodes(node: XmlNode): XmlNode[] {
  const out: XmlNode[] = [];
  const walk = (n: XmlNode) => {
    const tag = n.tag.toLowerCase();
    if (tag === 'effect') {
      out.push(n);
      return;
    }
    if (tag === 'filter') {
      const hasEffectChild = n.children.some((c) => c.tag.toLowerCase() === 'effect');
      if (!hasEffectChild) {
        out.push(n);
        return;
      }
    }
    for (const c of n.children) walk(c);
  };
  walk(node);
  return out;
}

function directChildText(node: XmlNode, tagName: string): string | undefined {
  const lower = tagName.toLowerCase();
  const child = node.children.find((c) => c.tag.toLowerCase() === lower);
  return child?.text?.trim() || undefined;
}

function numAttr(node: XmlNode, keys: string[], fallback?: number): number | undefined {
  for (const k of keys) {
    const raw = node.attrs[k];
    if (raw !== undefined && raw !== '') {
      const n = Number(raw);
      if (Number.isFinite(n)) return n;
    }
  }
  return fallback;
}

function parseColor(raw: string | undefined, fallback: string): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed;
  // Convert #AARRGGBB (Alight Motion style) -> #RRGGBB
  if (/^#[0-9a-fA-F]{8}$/.test(trimmed)) {
    return `#${trimmed.slice(3)}`;
  }
  if (/^0x[0-9a-fA-F]{6,8}$/i.test(trimmed)) {
    const hex = trimmed.slice(2);
    return `#${hex.length === 8 ? hex.slice(2) : hex}`;
  }
  return fallback;
}

function parseVec(raw: string | undefined): number[] {
  if (!raw) return [];
  return raw
    .split(/[,\s;]+/)
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isFinite(n));
}

function parseEasing(raw: string | undefined): EasingType {
  if (!raw) return 'linear';
  const low = raw.toLowerCase();
  if (low.includes('step') || low.includes('hold')) return 'step';
  if (low.includes('overshoot')) return 'overshoot';
  if (low.includes('bounce')) return 'bounce';
  if (low.includes('elastic')) return 'elastic';
  if (low.includes('easeinout') || low.includes('cubicbezier') || low.includes('bezier')) {
    return 'easeInOut';
  }
  if (low.includes('easein')) return 'easeIn';
  if (low.includes('easeout')) return 'easeOut';
  if (low.includes('ease')) return 'ease';
  return 'linear';
}

const EFFECT_ALIASES: Array<[RegExp, string]> = [
  [/s_?sharpen|sapphire.*sharpen|smart.?sharpen|com\.genarts\.sapphire\.sharpen/i, 's_sharpen'],
  [/unsharp.?mask|adbe\s*unsharp/i, 'ae_unsharp_mask'],
  [/sharpen/i, 's_sharpen'],
  [/blurmocurves|s_?blurmocurves|motion.?curve|blur\.curves/i, 's_blur_mo_curves'],
  [/s_?shake|camera.?shake|auto.?shake|com\.alightcreative\.effects\.shake|\bshake\b/i, 's_shake'],
  [/s_?glow|sapphire.*glow|com\.alightcreative\.effects\.glow|adbe\s*glo2|\bglow\b/i, 's_glow'],
  [/cc\s*light\s*sweep|light.?sweep/i, 'cc_light_sweep'],
  [/cc\s*toner|tritone/i, 'cc_toner'],
  [/cc\s*radial\s*fast\s*blur|radial.?blur|adbe\s*radial\s*blur/i, 'radial_blur'],
  [/gaussian|blur\.gaussian|adbe\s*gaussian/i, 'gaussian_blur'],
  [/box.?blur/i, 'box_blur'],
  [/lens.?blur/i, 'lens_blur'],
  [/directional.?blur|motion.?blur/i, 'motion_blur_fx'],
  [/zoom.?blur/i, 'zoom_blur'],
  [/tilt.?shift/i, 'tilt_shift'],
  [/motion.?tile|tiles|adbe\s*tile/i, 'motion_tile'],
  [/rgb.?split|chromatic|warpchroma|shiftchannels/i, 'rgb_split'],
  [/wave.?warp/i, 'wave_warp'],
  [/turbulen/i, 'turbulence'],
  [/ripple/i, 'ripple'],
  [/twirl|twist|swirl/i, 'twirl'],
  [/bulge/i, 'bulge'],
  [/pinch/i, 'pinch'],
  [/vignette/i, 'vignette'],
  [/exposure|gamma/i, 'exposure'],
  [/brightness|contrast/i, 'brightness_contrast'],
  [/hue|saturation|hsl/i, 'hsl_adjust'],
  [/levels/i, 'levels'],
  [/curves/i, 'curves'],
  [/invert/i, 'invert'],
  [/posterize/i, 'posterize'],
  [/threshold/i, 'threshold'],
  [/mirror/i, 'mirror'],
  [/kaleidoscope/i, 'kaleidoscope'],
  [/pixelate|mosaic/i, 'mosaic_pixelate'],
  [/halftone/i, 'halftone'],
  [/vignette/i, 'vignette'],
  [/grain/i, 'film_grain'],
  [/flare/i, 'lens_flare_fx'],
  [/glitch/i, 'glitch_scan'],
  [/vhs/i, 'vhs_tape'],
  [/crt/i, 'crt_scan'],
  [/chroma.?key/i, 'chroma_key'],
  [/luma.?key/i, 'luma_key'],
];

/**
 * Maps After Effects, Boris FX Sapphire (S_*), Premiere, or Alight Motion XML effect IDs/names
 * to a SilenceFlow GLSL base effect ID.
 */
export function mapExternalEffectNameToBaseId(rawName: string): string {
  const trimmed = rawName.trim();
  const exact = getBaseEffect(trimmed);
  if (exact) return exact.id;

  const lower = trimmed.toLowerCase();
  const byExactName = BASE_EFFECTS.find((b) => b.name.toLowerCase() === lower);
  if (byExactName) return byExactName.id;

  for (const [pattern, targetId] of EFFECT_ALIASES) {
    if (pattern.test(trimmed)) {
      return targetId;
    }
  }

  return 's_sharpen';
}

function parseEffectNode(node: XmlNode): EffectInstance {
  const rawId =
    node.attrs.id ||
    node.attrs.effectid ||
    node.attrs.name ||
    directChildText(node, 'effectid') ||
    directChildText(node, 'name') ||
    'S_Sharpen';

  const baseId = mapExternalEffectNameToBaseId(rawId);
  const baseDef = getBaseEffect(baseId) ?? BASE_EFFECTS[0];
  const params: Record<string, number> = {};
  for (const p of baseDef.params) {
    params[p.key] = p.defaultValue;
  }

  const label =
    node.attrs.label ||
    node.attrs.name ||
    directChildText(node, 'name') ||
    baseDef.name;

  // Read properties/parameters inside <effect>
  const propNodes = [
    ...node.children.filter((c) =>
      ['property', 'param', 'parameter', 'kf'].includes(c.tag.toLowerCase())
    ),
  ];

  for (const prop of propNodes) {
    const pName = (
      prop.attrs.name ||
      prop.attrs.id ||
      directChildText(prop, 'name') ||
      ''
    ).toLowerCase();
    const rawVal =
      prop.attrs.value ??
      prop.attrs.v ??
      directChildText(prop, 'value') ??
      prop.children.find((c) => c.tag.toLowerCase() === 'kf')?.attrs.v;
    const valNum = rawVal !== undefined ? parseVec(rawVal)[0] : undefined;
    if (valNum === undefined) continue;

    // Match directly to base param keys or common AE/AM aliases
    const matched = baseDef.params.find(
      (bp) =>
        bp.key.toLowerCase() === pName ||
        bp.label.toLowerCase() === pName ||
        (pName.includes('amount') && bp.key === 'amount') ||
        (pName.includes('sharp') && bp.key === 'amount') ||
        (pName.includes('strength') && (bp.key === 'amount' || bp.key === 'intensity' || bp.key === 'strength')) ||
        ((pName.includes('radius') || pName.includes('width')) && (bp.key === 'radius' || bp.key === 'width')) ||
        (pName.includes('thresh') && bp.key === 'threshold') ||
        (pName.includes('freq') && bp.key === 'frequency') ||
        (pName.includes('amp') && bp.key === 'amplitude') ||
        ((pName.includes('zdist') || pName.includes('zoom') || pName.includes('scale')) && bp.key === 'zDist') ||
        (pName.includes('rot') && (bp.key === 'rotate' || bp.key === 'rotation')) ||
        (pName.includes('angle') && bp.key === 'angle') ||
        (pName.includes('mix') && bp.key === 'mix')
    );

    if (matched) {
      params[matched.key] = Math.max(matched.min, Math.min(matched.max, valNum));
    }
  }

  // Also check attributes directly on <effect> (e.g. amount="2.1" radius="2.5")
  for (const bp of baseDef.params) {
    const attrVal = numAttr(node, [bp.key, bp.key.toLowerCase()]);
    if (attrVal !== undefined) {
      params[bp.key] = Math.max(bp.min, Math.min(bp.max, attrVal));
    }
  }

  const enabled = node.attrs.enabled !== 'false' && directChildText(node, 'enabled') !== 'false';
  const mix = numAttr(node, ['mix'], 100) ?? 100;

  return {
    id: uid('fx'),
    baseEffectId: baseDef.id,
    presetName: label,
    enabled,
    mix: Math.max(0, Math.min(100, mix)),
    effectOnly: node.attrs.effectOnly === 'true',
    params,
  };
}

function normalizeTime(rawTime: number, isMilliseconds: boolean, layerIn: number, layerDuration: number, maxRawTime: number): number {
  if (isMilliseconds) {
    return Number((rawTime / 1000).toFixed(4));
  }
  // If keyframe timestamps look normalized [0..1] while layerDuration > 1.5
  if (maxRawTime <= 1.0001 && rawTime >= 0 && rawTime <= 1.0001 && layerDuration > 1.5) {
    return Number((layerIn + rawTime * layerDuration).toFixed(4));
  }
  return Number(Math.max(0, rawTime).toFixed(4));
}

function parsePropertyKeyframes(
  node: XmlNode,
  isMs: boolean,
  layerIn: number,
  layerDuration: number,
  compWidth: number,
  compHeight: number,
  outKeyframes: KeyframeStore
): void {
  const props = node.children.filter((c) => c.tag.toLowerCase() === 'property');
  for (const prop of props) {
    const pName = (prop.attrs.name || '').toLowerCase();
    const kfNodes = prop.children.filter((c) => c.tag.toLowerCase() === 'kf');
    if (kfNodes.length === 0) continue;

    const rawTimes = kfNodes.map((k) => numAttr(k, ['t', 'time'], 0) ?? 0);
    const maxT = Math.max(...rawTimes, 0);

    for (const kf of kfNodes) {
      const rawT = numAttr(kf, ['t', 'time'], 0) ?? 0;
      const t = normalizeTime(rawT, isMs, layerIn, layerDuration, maxT);
      const easing = parseEasing(kf.attrs.e || kf.attrs.easing);
      const vals = parseVec(kf.attrs.v ?? kf.attrs.value ?? kf.text);
      if (vals.length === 0) continue;

      if (pName === 'location' || pName === 'position' || pName === 'pos') {
        const x = vals[0] <= 2 && compWidth > 10 && vals[0] >= 0 ? vals[0] * compWidth : vals[0];
        const y =
          vals[1] !== undefined
            ? vals[1] <= 2 && compHeight > 10 && vals[1] >= 0
              ? vals[1] * compHeight
              : vals[1]
            : compHeight / 2;
        (outKeyframes['transform.x'] ??= []).push({ id: uid('kf'), time: t, value: x, easing });
        (outKeyframes['transform.y'] ??= []).push({ id: uid('kf'), time: t, value: y, easing });
      } else if (pName === 'scale') {
        const sx = vals[0];
        const sy = vals[1] ?? sx;
        (outKeyframes['transform.scaleX'] ??= []).push({ id: uid('kf'), time: t, value: sx, easing });
        (outKeyframes['transform.scaleY'] ??= []).push({ id: uid('kf'), time: t, value: sy, easing });
      } else if (pName === 'rotation' || pName === 'rot') {
        (outKeyframes['transform.rotation'] ??= []).push({ id: uid('kf'), time: t, value: vals[0], easing });
      } else if (pName === 'opacity' || pName === 'alpha') {
        const opacityVal = vals[0] <= 1.0 && vals[0] >= 0 ? vals[0] * 100 : vals[0];
        (outKeyframes.opacity ??= []).push({ id: uid('kf'), time: t, value: opacityVal, easing });
      }
    }
  }

  // Sort every track chronologically
  for (const key of Object.keys(outKeyframes)) {
    outKeyframes[key].sort((a, b) => a.time - b.time);
  }
}

function parseGenericOrAlightLayer(
  node: XmlNode,
  comp: { width: number; height: number; duration: number },
  isMs: boolean
): Layer | null {
  const tag = node.tag.toLowerCase();
  let layerType: LayerType = 'shape';
  if (tag === 'text') layerType = 'text';
  else if (tag === 'image') layerType = 'image';
  else if (tag === 'video' || tag === 'clipitem' || tag === 'asset-clip') layerType = 'video';
  else if (tag === 'audio') layerType = 'audio';
  else if (tag === 'solid' || tag === 'color') layerType = 'solid';
  else if (tag === 'gradient') layerType = 'gradient';
  else if (tag === 'group' || tag === 'embedscene') layerType = 'group';
  else if (tag === 'camera') layerType = 'camera';
  else if (tag === 'nullobj' || tag === 'adjustment') layerType = 'adjustment';
  else if (tag === 'layer') {
    const attrType = (node.attrs.type || 'shape').toLowerCase() as LayerType;
    layerType = attrType;
  }

  const rawIn = numAttr(node, ['startTime', 'inTime', 'in', 'start'], 0) ?? 0;
  const rawOut =
    numAttr(node, ['endTime', 'outTime', 'out', 'end'], isMs ? comp.duration * 1000 : comp.duration) ??
    (isMs ? comp.duration * 1000 : comp.duration);

  const inTime = isMs && rawIn >= 0 ? rawIn / 1000 : Math.max(0, rawIn);
  const outTime = Math.max(inTime + 0.1, isMs ? rawOut / 1000 : rawOut);
  const layerDuration = Math.max(0.1, outTime - inTime);

  const layer = createLayer(layerType, comp, {
    name: node.attrs.label || node.attrs.name || directChildText(node, 'name') || `XML ${layerType}`,
    inTime,
    outTime,
    visible: node.attrs.hidden !== 'true' && node.attrs.visible !== 'false',
    opacity: (() => {
      const op = numAttr(node, ['opacity'], 100) ?? 100;
      return op <= 1 ? op * 100 : op;
    })(),
  });

  // Transform node or direct transform child properties
  const transformNode = node.children.find((c) => c.tag.toLowerCase() === 'transform') ?? node;
  const locProp = transformNode.children.find(
    (c) => c.tag.toLowerCase() === 'location' || c.tag.toLowerCase() === 'position'
  );
  if (locProp) {
    const coords = parseVec(locProp.attrs.value || locProp.attrs.v || locProp.text);
    if (coords.length >= 2) {
      layer.transform.x = coords[0];
      layer.transform.y = coords[1];
    }
  } else {
    const ax = numAttr(transformNode, ['x']);
    const ay = numAttr(transformNode, ['y']);
    if (ax !== undefined) layer.transform.x = ax;
    if (ay !== undefined) layer.transform.y = ay;
  }

  const rotNode = transformNode.children.find((c) => c.tag.toLowerCase() === 'rotation');
  if (rotNode) {
    layer.transform.rotation = parseVec(rotNode.attrs.value || rotNode.attrs.v || rotNode.text)[0] ?? 0;
  } else if (node.attrs.rotation !== undefined) {
    layer.transform.rotation = Number(node.attrs.rotation) || 0;
  }

  const scaleNode = transformNode.children.find((c) => c.tag.toLowerCase() === 'scale');
  if (scaleNode) {
    const sc = parseVec(scaleNode.attrs.value || scaleNode.attrs.v || scaleNode.text);
    if (sc.length >= 1) {
      layer.transform.scaleX = sc[0];
      layer.transform.scaleY = sc[1] ?? sc[0];
    }
  }

  // Keyframes from <property><kf .../></property>
  parsePropertyKeyframes(
    node,
    isMs,
    inTime,
    layerDuration,
    comp.width,
    comp.height,
    layer.keyframes
  );
  if (transformNode !== node) {
    parsePropertyKeyframes(
      transformNode,
      isMs,
      inTime,
      layerDuration,
      comp.width,
      comp.height,
      layer.keyframes
    );
  }

  // Text content
  if (layer.type === 'text' && layer.text) {
    const content =
      directChildText(node, 'content') ||
      node.attrs.text ||
      node.attrs.content ||
      node.text.trim() ||
      layer.name;
    layer.text.content = content;
    const fontSize = numAttr(node, ['size', 'fontSize']);
    if (fontSize) layer.text.fontSize = fontSize;
    const fill = node.children.find((c) => c.tag.toLowerCase() === 'fill');
    layer.text.fillColor = parseColor(fill?.attrs.color || node.attrs.color, layer.text.fillColor);
  }

  // Shape dimensions & fill
  if (layer.type === 'shape' && layer.shape) {
    const s = (node.attrs.s || '').toLowerCase();
    if (s.includes('circle') || s.includes('oval') || s.includes('ellipse')) layer.shape.kind = 'oval';
    else if (s.includes('star')) layer.shape.kind = 'star';
    else if (s.includes('rect')) layer.shape.kind = 'roundedRect';
    const w = numAttr(node, ['width']);
    const h = numAttr(node, ['height']);
    if (w) layer.shape.width = w;
    if (h) layer.shape.height = h;
    const fill = node.children.find((c) => c.tag.toLowerCase() === 'fill');
    if (fill?.attrs.color) {
      layer.shape.fillMode = 'solid';
      layer.shape.fillColor = parseColor(fill.attrs.color, layer.shape.fillColor);
    }
  }

  // Solid / gradient color
  if ((layer.type === 'solid' || layer.type === 'gradient') && layer.solid) {
    const fill = node.children.find((c) => c.tag.toLowerCase() === 'fill');
    layer.solid.color = parseColor(fill?.attrs.color || node.attrs.color, layer.solid.color);
  }

  // Effects
  const effectNodes = findEffectNodes(node);
  layer.effects = effectNodes.map(parseEffectNode);

  return layer;
}

/**
 * Parses an Alight Motion (<scene>), Final Cut Pro / Premiere (<xmeml>/<fcpxml>),
 * or generic motion XML document into a valid SilenceFlow v2 Project.
 */
export function parseXmlToProject(xmlText: string, fallbackName = 'Imported XML Project'): Project {
  const root = parseXmlTree(xmlText);
  const rootTag = root.tag.toLowerCase();

  const cleanFallback = fallbackName.replace(/\.xml$/i, '').trim() || 'Imported XML Project';

  // 1. Alight Motion XML (<scene> or wrapper containing <scene>)
  const sceneNode = rootTag === 'scene' ? root : findFirst(root, 'scene');
  if (sceneNode) {
    const width = Math.max(64, Math.min(4096, numAttr(sceneNode, ['width', 'exportWidth'], 1080) ?? 1080));
    const height = Math.max(64, Math.min(4096, numAttr(sceneNode, ['height', 'exportHeight'], 1920) ?? 1920));
    const rawFps = numAttr(sceneNode, ['fps'], 30) ?? 30;
    const fps: 24 | 30 | 60 = rawFps >= 50 ? 60 : rawFps <= 26 ? 24 : 30;
    const rawTotal = numAttr(sceneNode, ['totalTime', 'duration'], 6000) ?? 6000;
    const isMs = rawTotal >= 120;
    const duration = Math.max(0.5, isMs ? rawTotal / 1000 : rawTotal);
    const background = parseColor(sceneNode.attrs.bgcolor || sceneNode.attrs.background, '#07070A');
    const title = sceneNode.attrs.title?.trim() || cleanFallback;

    const proj = createProject({ name: title, width, height, fps, background, duration });
    const comp = proj.compositions[0];

    const layerTags = new Set([
      'shape',
      'text',
      'solid',
      'gradient',
      'image',
      'video',
      'audio',
      'nullobj',
      'group',
      'camera',
      'embedscene',
      'layer',
    ]);

    const parsedLayers: Layer[] = [];
    for (const child of sceneNode.children) {
      if (layerTags.has(child.tag.toLowerCase())) {
        const layer = parseGenericOrAlightLayer(child, comp, isMs);
        if (layer) parsedLayers.push(layer);
      }
    }

    if (parsedLayers.length === 0) {
      parsedLayers.push(
        createLayer('text', comp, {
          name: 'Imported Scene Title',
          effects: findEffectNodes(sceneNode).map(parseEffectNode),
        })
      );
    }

    comp.layers = parsedLayers;
    return proj;
  }

  // 2. Final Cut Pro / Premiere Pro XML (<xmeml> / <fcpxml>)
  if (rootTag === 'xmeml' || rootTag === 'fcpxml') {
    const seqNode = findFirst(root, 'sequence') ?? findFirst(root, 'project') ?? root;
    const width = Math.max(
      64,
      Math.min(4096, Number(directChildText(seqNode, 'width') || numAttr(seqNode, ['width'], 1080) || 1080))
    );
    const height = Math.max(
      64,
      Math.min(4096, Number(directChildText(seqNode, 'height') || numAttr(seqNode, ['height'], 1920) || 1920))
    );
    const timebase = Number(directChildText(seqNode, 'timebase') || 30) || 30;
    const fps: 24 | 30 | 60 = timebase >= 50 ? 60 : timebase <= 26 ? 24 : 30;
    const seqDurFrames = Number(directChildText(seqNode, 'duration') || fps * 6);
    const duration = Math.max(1, seqDurFrames > 60 ? seqDurFrames / fps : seqDurFrames);
    const title = directChildText(seqNode, 'name') || seqNode.attrs.name || cleanFallback;

    const proj = createProject({ name: title, width, height, fps, background: '#07070A', duration });
    const comp = proj.compositions[0];

    const clipNodes = findAll(seqNode, ['clipitem', 'asset-clip', 'title']);
    const parsedLayers: Layer[] = [];

    for (const clip of clipNodes) {
      const startFrames = Number(directChildText(clip, 'start') || numAttr(clip, ['offset'], 0) || 0);
      const endFrames = Number(
        directChildText(clip, 'end') || startFrames + (Number(directChildText(clip, 'duration')) || fps * 3)
      );
      const inTime = Math.max(0, startFrames / fps);
      const outTime = Math.max(inTime + 0.2, endFrames / fps);
      const effects = findEffectNodes(clip).map(parseEffectNode);

      const isTitle = clip.tag.toLowerCase() === 'title';
      const l = createLayer(isTitle ? 'text' : 'shape', comp, {
        name: directChildText(clip, 'name') || clip.attrs.name || 'Imported Clip',
        inTime,
        outTime,
        effects,
      });
      if (isTitle && l.text) {
        l.text.content = directChildText(clip, 'text') || clip.attrs.name || 'Imported Title';
      }
      parsedLayers.push(l);
    }

    if (parsedLayers.length === 0) {
      parsedLayers.push(
        createLayer('solid', comp, {
          name: 'Imported Timeline Solid',
          effects: findEffectNodes(root).map(parseEffectNode),
        })
      );
    }
    comp.layers = parsedLayers;
    return proj;
  }

  // 3. Generic SilenceFlow / AE XML (<project>, <composition>, <preset>, <effects>)
  const compNode = findFirst(root, 'composition') ?? findFirst(root, 'comp') ?? root;
  const width = Math.max(64, Math.min(4096, numAttr(compNode, ['width'], 1080) ?? 1080));
  const height = Math.max(64, Math.min(4096, numAttr(compNode, ['height'], 1920) ?? 1920));
  const rawFps = numAttr(compNode, ['fps'], 30) ?? 30;
  const fps: 24 | 30 | 60 = rawFps >= 50 ? 60 : rawFps <= 26 ? 24 : 30;
  const duration = Math.max(0.5, numAttr(compNode, ['duration', 'totalTime'], 6) ?? 6);
  const title = root.attrs.name || compNode.attrs.name || cleanFallback;

  const proj = createProject({
    name: title,
    width,
    height,
    fps,
    background: parseColor(compNode.attrs.background, '#07070A'),
    duration,
  });
  const comp: Composition = proj.compositions[0];

  const layerNodes = findAll(compNode, ['layer', 'shape', 'text', 'solid', 'gradient', 'image', 'video']);
  if (layerNodes.length > 0) {
    comp.layers = layerNodes
      .map((n) => parseGenericOrAlightLayer(n, comp, false))
      .filter((x): x is Layer => x !== null);
  } else {
    const effects = findEffectNodes(root).map(parseEffectNode);
    const keyframes: KeyframeStore = {};
    parsePropertyKeyframes(root, false, 0, comp.duration, comp.width, comp.height, keyframes);
    comp.layers = [
      createLayer('text', comp, {
        name: title,
        effects,
        keyframes,
      }),
    ];
  }

  return proj;
}

/**
 * Extracts effects and keyframes from an AE / Alight Motion XML preset or project clip
 * so they can be applied directly onto the active layer in the editor.
 */
export function parseXmlToEffectStackAndKeyframes(
  xmlText: string,
  compWidth = 1080,
  compHeight = 1920,
  layerIn = 0,
  layerDuration = 6
): { name: string; effects: EffectInstance[]; keyframes: KeyframeStore } {
  const root = parseXmlTree(xmlText);
  const effectNodes = findEffectNodes(root);
  const effects = effectNodes.map(parseEffectNode);

  const keyframes: KeyframeStore = {};
  const sceneNode = root.tag.toLowerCase() === 'scene' ? root : findFirst(root, 'scene');
  const rawTotal = sceneNode ? numAttr(sceneNode, ['totalTime', 'duration'], 6000) ?? 6000 : 0;
  const isMs = rawTotal >= 120;

  const allPropContainers = [root, ...findAll(root, ['transform', 'shape', 'text', 'layer', 'solid'])];
  for (const container of allPropContainers) {
    parsePropertyKeyframes(container, isMs, layerIn, layerDuration, compWidth, compHeight, keyframes);
  }

  // Deduplicate identical property keyframe IDs while keeping chronological order
  for (const key of Object.keys(keyframes)) {
    const seen = new Set<string>();
    const list: Keyframe[] = [];
    for (const kf of keyframes[key]) {
      const sig = `${kf.time}_${kf.value}`;
      if (!seen.has(sig)) {
        seen.add(sig);
        list.push(kf);
      }
    }
    list.sort((a, b) => a.time - b.time);
    keyframes[key] = list;
  }

  if (effects.length === 0 && Object.keys(keyframes).length === 0) {
    throw new Error('No effects or keyframe properties found inside XML file.');
  }

  const name =
    root.attrs.name ||
    root.attrs.title ||
    sceneNode?.attrs.title ||
    effects[0]?.presetName ||
    'XML Preset';

  return { name, effects, keyframes };
}
