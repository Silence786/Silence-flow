import React, { useRef } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Italic,
  Strikethrough,
  Type,
  Underline,
  Upload,
} from 'lucide-react';
import { useEditorStore } from '../../../store/useEditorStore';
import { useAppStore } from '../../../store/useAppStore';
import { BUNDLED_FONTS, importCustomFontFile } from '../../../utils/fonts';
import { createLayer } from '../../../engine/projectMigration';

export const TextFontSheet: React.FC = () => {
  const { getActiveComp, getSelectedLayer, updateLayer, addLayer, setFontManagerOpen } = useEditorStore();
  const { customFonts, setCustomFonts, showToast } = useAppStore();
  const comp = getActiveComp();
  const layer = getSelectedLayer();
  const fontInputRef = useRef<HTMLInputElement>(null);

  if (!comp) return null;

  if (!layer || layer.type !== 'text' || !layer.text) {
    return (
      <div className="py-4 text-center space-y-3">
        <p className="text-xs text-[var(--sf-text-muted)]">Select a Text layer or create a new one.</p>
        <button
          type="button"
          onClick={() => addLayer(createLayer('text', comp))}
          className="min-h-[44px] px-4 rounded-2xl bg-[#7C5CFF] text-white text-xs font-medium inline-flex items-center gap-2 cursor-pointer"
        >
          <Type className="w-4 h-4" />
          <span>Add Text Layer</span>
        </button>
      </div>
    );
  }

  const td = layer.text;

  const handleImportFont = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const fam = await importCustomFontFile(file);
      setCustomFonts([...customFonts, fam]);
      updateLayer(layer.id, (l) => {
        if (l.text) l.text.fontFamily = fam;
      });
      showToast(`Loaded font "${fam}"`, 'success');
    } catch {
      showToast('Failed to load TTF/OTF font', 'error');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-3.5">
      <input
        ref={fontInputRef}
        type="file"
        accept=".ttf,.otf,.woff,.woff2"
        onChange={handleImportFont}
        className="hidden"
      />

      <textarea
        rows={2}
        dir={td.rtl ? 'rtl' : 'ltr'}
        value={td.content}
        onChange={(e) =>
          updateLayer(layer.id, (l) => {
            if (l.text) l.text.content = e.target.value;
          })
        }
        placeholder="Enter text..."
        className="w-full p-3 rounded-2xl bg-black/15 dark:bg-white/5 border border-[var(--sf-border)] text-sm"
      />

      {/* Font Family & Manager */}
      <div className="flex items-center gap-2">
        <select
          value={td.fontFamily}
          onChange={(e) =>
            updateLayer(layer.id, (l) => {
              if (l.text) l.text.fontFamily = e.target.value;
            })
          }
          className="flex-1 min-h-[42px] px-3 rounded-2xl bg-black/15 dark:bg-white/5 border border-[var(--sf-border)] text-xs"
        >
          {customFonts.map((f) => (
            <option key={`custom_${f}`} value={f} className="bg-[#14141C]">
              {f} (Imported)
            </option>
          ))}
          {BUNDLED_FONTS.map((f) => (
            <option key={f.family} value={f.family} className="bg-[#14141C]">
              {f.family} — {f.script}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={() => fontInputRef.current?.click()}
          className="min-h-[42px] px-3 rounded-2xl liquid-glass text-xs flex items-center gap-1.5 shrink-0 cursor-pointer"
        >
          <Upload className="w-3.5 h-3.5 text-[#3DE0FF]" />
          <span>TTF/OTF</span>
        </button>
        <button
          type="button"
          onClick={() => setFontManagerOpen(true)}
          className="min-h-[42px] px-3 rounded-2xl liquid-glass text-xs shrink-0 cursor-pointer"
        >
          Fonts
        </button>
      </div>

      {/* Style & Alignment Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex gap-1">
          <button
            type="button"
            onClick={() => updateLayer(layer.id, (l) => { if (l.text) l.text.bold = !l.text.bold; })}
            aria-label="Bold"
            className={`w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer ${td.bold ? 'bg-[#7C5CFF] text-white' : 'bg-white/5'}`}
          >
            <Bold className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => updateLayer(layer.id, (l) => { if (l.text) l.text.italic = !l.text.italic; })}
            aria-label="Italic"
            className={`w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer ${td.italic ? 'bg-[#7C5CFF] text-white' : 'bg-white/5'}`}
          >
            <Italic className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => updateLayer(layer.id, (l) => { if (l.text) l.text.underline = !l.text.underline; })}
            aria-label="Underline"
            className={`w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer ${td.underline ? 'bg-[#7C5CFF] text-white' : 'bg-white/5'}`}
          >
            <Underline className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => updateLayer(layer.id, (l) => { if (l.text) l.text.lineThrough = !l.text.lineThrough; })}
            aria-label="Line through"
            className={`w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer ${td.lineThrough ? 'bg-[#7C5CFF] text-white' : 'bg-white/5'}`}
          >
            <Strikethrough className="w-4 h-4" />
          </button>
        </div>

        <div className="flex gap-1">
          {(['left', 'center', 'right'] as const).map((al) => (
            <button
              key={al}
              type="button"
              onClick={() => updateLayer(layer.id, (l) => { if (l.text) l.text.align = al; })}
              aria-label={`Align ${al}`}
              className={`w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer ${td.align === al ? 'bg-[#3DE0FF] text-black' : 'bg-white/5'}`}
            >
              {al === 'left' ? <AlignLeft className="w-4 h-4" /> : al === 'center' ? <AlignCenter className="w-4 h-4" /> : <AlignRight className="w-4 h-4" />}
            </button>
          ))}
          <button
            type="button"
            onClick={() => updateLayer(layer.id, (l) => { if (l.text) l.text.rtl = !l.text.rtl; })}
            className={`min-h-[36px] px-2.5 rounded-xl text-xs cursor-pointer ${td.rtl ? 'bg-[#3DE0FF] text-black font-medium' : 'bg-white/5'}`}
          >
            RTL
          </button>
        </div>
      </div>

      {/* Size, Tracking, Curve */}
      <div className="grid grid-cols-3 gap-2.5 text-xs">
        <label className="space-y-1">
          <span className="text-[var(--sf-text-muted)]">Size ({td.fontSize})</span>
          <input
            type="range"
            min={16}
            max={240}
            value={td.fontSize}
            onChange={(e) => updateLayer(layer.id, (l) => { if (l.text) l.text.fontSize = Number(e.target.value); })}
            className="w-full accent-[#7C5CFF]"
          />
        </label>
        <label className="space-y-1">
          <span className="text-[var(--sf-text-muted)]">Track ({td.tracking})</span>
          <input
            type="range"
            min={-10}
            max={40}
            value={td.tracking}
            onChange={(e) => updateLayer(layer.id, (l) => { if (l.text) l.text.tracking = Number(e.target.value); })}
            className="w-full accent-[#7C5CFF]"
          />
        </label>
        <label className="space-y-1">
          <span className="text-[var(--sf-text-muted)]">Curve ({td.curveRadius})</span>
          <input
            type="range"
            min={-500}
            max={500}
            step={10}
            value={td.curveRadius}
            onChange={(e) => updateLayer(layer.id, (l) => { if (l.text) l.text.curveRadius = Number(e.target.value); })}
            className="w-full accent-[#3DE0FF]"
          />
        </label>
      </div>

      {/* Fill, Stroke, Glow, Background Box */}
      <div className="flex flex-wrap items-center gap-3 text-xs pt-1 border-t border-[var(--sf-border)]">
        <label className="flex items-center gap-1.5">
          <span>Fill</span>
          <input
            type="color"
            value={td.fillColor}
            onChange={(e) => updateLayer(layer.id, (l) => { if (l.text) l.text.fillColor = e.target.value; })}
            className="w-7 h-7 rounded bg-transparent border-0"
          />
        </label>
        <button
          type="button"
          onClick={() => updateLayer(layer.id, (l) => { if (l.text) l.text.fillType = l.text.fillType === 'solid' ? 'gradient' : 'solid'; })}
          className={`px-2.5 py-1.5 rounded-lg cursor-pointer ${td.fillType === 'gradient' ? 'bg-[#7C5CFF] text-white' : 'bg-white/5'}`}
        >
          Gradient
        </button>
        {td.fillType === 'gradient' && (
          <input
            type="color"
            value={td.fillColor2}
            onChange={(e) => updateLayer(layer.id, (l) => { if (l.text) l.text.fillColor2 = e.target.value; })}
            className="w-7 h-7 rounded bg-transparent border-0"
          />
        )}
        <button
          type="button"
          onClick={() => updateLayer(layer.id, (l) => { if (l.text) l.text.strokeEnabled = !l.text.strokeEnabled; })}
          className={`px-2.5 py-1.5 rounded-lg cursor-pointer ${td.strokeEnabled ? 'bg-[#3DE0FF] text-black font-medium' : 'bg-white/5'}`}
        >
          Stroke
        </button>
        <button
          type="button"
          onClick={() => updateLayer(layer.id, (l) => { if (l.text) l.text.glowEnabled = !l.text.glowEnabled; })}
          className={`px-2.5 py-1.5 rounded-lg cursor-pointer ${td.glowEnabled ? 'bg-[#7C5CFF] text-white' : 'bg-white/5'}`}
        >
          Glow
        </button>
        <button
          type="button"
          onClick={() => updateLayer(layer.id, (l) => { if (l.text) l.text.bgBoxEnabled = !l.text.bgBoxEnabled; })}
          className={`px-2.5 py-1.5 rounded-lg cursor-pointer ${td.bgBoxEnabled ? 'bg-[#3DE0FF] text-black font-medium' : 'bg-white/5'}`}
        >
          BG Box
        </button>
      </div>
    </div>
  );
};
