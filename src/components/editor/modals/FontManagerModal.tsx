import React, { useRef, useState } from 'react';
import { Upload, X } from 'lucide-react';
import { useEditorStore } from '../../../store/useEditorStore';
import { useAppStore } from '../../../store/useAppStore';
import { BUNDLED_FONTS, importCustomFontFile } from '../../../utils/fonts';

export const FontManagerModal: React.FC = () => {
  const { fontManagerOpen, setFontManagerOpen, getSelectedLayer, updateLayer } = useEditorStore();
  const { customFonts, setCustomFonts, showToast } = useAppStore();
  const layer = getSelectedLayer();
  const [filter, setFilter] = useState('All');
  const fileRef = useRef<HTMLInputElement>(null);

  if (!fontManagerOpen) return null;

  const scripts = ['All', 'Latin', 'Display', 'Arabic / Urdu', 'Devanagari', 'Monospace'];
  const list = BUNDLED_FONTS.filter((f) => filter === 'All' || f.script === filter);

  const handleSelectFont = (family: string) => {
    if (layer?.type === 'text' && layer.text) {
      updateLayer(layer.id, (l) => {
        if (l.text) {
          l.text.fontFamily = family;
          if (family.includes('Urdu') || family.includes('Arabic') || family === 'Amiri') {
            l.text.rtl = true;
          }
        }
      });
      showToast(`Applied font ${family}`, 'success');
      setFontManagerOpen(false);
    }
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const fam = await importCustomFontFile(file);
      setCustomFonts([...customFonts, fam]);
      handleSelectFont(fam);
    } catch {
      showToast('Unsupported font file', 'error');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4">
      <div className="w-full max-w-lg max-h-[82vh] rounded-3xl liquid-glass-strong p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">Font Manager ({BUNDLED_FONTS.length + customFonts.length})</h2>
          <div className="flex items-center gap-2">
            <input ref={fileRef} type="file" accept=".ttf,.otf,.woff,.woff2" onChange={handleUpload} className="hidden" />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="min-h-[38px] px-3 rounded-xl bg-[#7C5CFF] text-white text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Import TTF/OTF</span>
            </button>
            <button
              type="button"
              onClick={() => setFontManagerOpen(false)}
              aria-label="Close font manager"
              className="w-9 h-9 rounded-xl flex items-center justify-center hover:bg-white/10 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {scripts.map((sc) => (
            <button
              key={sc}
              type="button"
              onClick={() => setFilter(sc)}
              className={`min-h-[34px] px-3 rounded-xl text-xs whitespace-nowrap shrink-0 cursor-pointer ${
                filter === sc ? 'bg-[#3DE0FF] text-black font-medium' : 'bg-white/5'
              }`}
            >
              {sc}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto space-y-2 pr-1">
          {customFonts.map((fam) => (
            <button
              key={`c_${fam}`}
              type="button"
              onClick={() => handleSelectFont(fam)}
              className="w-full p-3 rounded-2xl bg-[#7C5CFF]/15 border border-[#7C5CFF]/40 flex items-center justify-between text-left cursor-pointer"
            >
              <span className="text-base" style={{ fontFamily: fam }}>{fam}</span>
              <span className="text-[11px] text-[#3DE0FF]">Imported</span>
            </button>
          ))}
          {list.map((f) => (
            <button
              key={f.family}
              type="button"
              onClick={() => handleSelectFont(f.family)}
              className="w-full p-3 rounded-2xl bg-black/15 dark:bg-white/5 hover:bg-white/10 border border-[var(--sf-border)] flex items-center justify-between gap-3 text-left cursor-pointer"
            >
              <div className="min-w-0">
                <p className="text-xs text-[var(--sf-text-muted)]">{f.family} · {f.script}</p>
                <p
                  className="text-lg mt-0.5 truncate"
                  style={{ fontFamily: `"${f.family}", sans-serif` }}
                  dir={f.script === 'Arabic / Urdu' ? 'rtl' : 'ltr'}
                >
                  {f.sampleText}
                </p>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
