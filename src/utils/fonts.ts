import { listFontRecords, saveFontRecord } from '../services/indexedDb';

export interface BundledFontInfo {
  family: string;
  script: 'Latin' | 'Arabic / Urdu' | 'Devanagari' | 'Monospace' | 'Display';
  sampleText: string;
}

export const BUNDLED_FONTS: BundledFontInfo[] = [
  { family: 'Plus Jakarta Sans', script: 'Latin', sampleText: 'Kinetic Motion' },
  { family: 'DM Sans', script: 'Latin', sampleText: 'Clean Studio' },
  { family: 'Outfit', script: 'Latin', sampleText: 'Modern Geometry' },
  { family: 'Manrope', script: 'Latin', sampleText: 'Sharp Headlines' },
  { family: 'Urbanist', script: 'Latin', sampleText: 'Sleek Editorial' },
  { family: 'Bricolage Grotesque', script: 'Display', sampleText: 'Expressive Type' },
  { family: 'Syne', script: 'Display', sampleText: 'Avant Garde' },
  { family: 'Bebas Neue', script: 'Display', sampleText: 'POSTER BOLD' },
  { family: 'Oswald', script: 'Display', sampleText: 'CONDENSED TITLE' },
  { family: 'Archivo', script: 'Latin', sampleText: 'Industrial Sans' },
  { family: 'Poppins', script: 'Latin', sampleText: 'Geometric Round' },
  { family: 'Playfair Display', script: 'Display', sampleText: 'Editorial Serif' },
  { family: 'Fraunces', script: 'Display', sampleText: 'Soft Optical Serif' },
  { family: 'Cormorant Garamond', script: 'Display', sampleText: 'Classic Luxury' },
  { family: 'Cinzel', script: 'Display', sampleText: 'CINEMA TITLES' },
  { family: 'Lora', script: 'Latin', sampleText: 'Storyteller Serif' },
  { family: 'JetBrains Mono', script: 'Monospace', sampleText: '00:12:24.08' },
  { family: 'Space Mono', script: 'Monospace', sampleText: 'TIME_CODE_99' },
  { family: 'Noto Nastaliq Urdu', script: 'Arabic / Urdu', sampleText: 'خاموشی کی روانی' },
  { family: 'Amiri', script: 'Arabic / Urdu', sampleText: 'استوديو الحركة' },
  { family: 'Noto Sans Arabic', script: 'Arabic / Urdu', sampleText: 'تصميم احترافي' },
  { family: 'Noto Sans Devanagari', script: 'Devanagari', sampleText: 'साइलेंस फ्लो स्टूडियो' },
  { family: 'Georgia', script: 'Latin', sampleText: 'System Classic' },
  { family: 'Impact', script: 'Display', sampleText: 'HIGH IMPACT' },
  { family: 'Trebuchet MS', script: 'Latin', sampleText: 'Humanist Sans' },
  { family: 'Courier New', script: 'Monospace', sampleText: 'TYPEWRITER 01' },
];

export async function importCustomFontFile(file: File): Promise<string> {
  const family = file.name.replace(/\.(ttf|otf|woff2?)$/i, '').replace(/[^a-zA-Z0-9 _-]/g, '').trim() || 'CustomFont';
  const buffer = await file.arrayBuffer();
  const face = new FontFace(family, buffer);
  await face.load();
  document.fonts.add(face);
  await saveFontRecord({
    id: `font_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    family,
    fileName: file.name,
    buffer,
    createdAt: Date.now(),
  });
  return family;
}

export async function restoreSavedCustomFonts(): Promise<string[]> {
  const records = await listFontRecords();
  const loaded: string[] = [];
  for (const rec of records) {
    try {
      const face = new FontFace(rec.family, rec.buffer);
      await face.load();
      document.fonts.add(face);
      loaded.push(rec.family);
    } catch {
      // Ignore corrupt font buffers
    }
  }
  return loaded;
}
