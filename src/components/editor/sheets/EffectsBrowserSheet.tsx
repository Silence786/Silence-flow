import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Copy, Eye, EyeOff, FileCode2, Plus, Search, Star, Trash2 } from 'lucide-react';
import { useEditorStore } from '../../../store/useEditorStore';
import { useAppStore } from '../../../store/useAppStore';
import {
  ALL_EFFECT_PRESETS,
  EFFECT_CATEGORIES,
  getBaseEffect,
} from '../../../engine/effectsCatalog';
import { EffectCategory, EffectPreset } from '../../../types/editor';
import { uid } from '../../../engine/projectMigration';
import { WebGL2Compositor } from '../../../engine/webglCompositor';
import { parseXmlToEffectStackAndKeyframes } from '../../../engine/xmlImporter';

const PresetThumb: React.FC<{ preset: EffectPreset; compositor: WebGL2Compositor }> = ({
  preset,
  compositor,
}) => {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (ref.current) compositor.renderPresetThumbnail(preset, ref.current);
  }, [preset.id, compositor]);

  return <canvas ref={ref} width={96} height={64} className="w-16 h-11 rounded-lg shrink-0 bg-black/40" />;
};

export const EffectsBrowserSheet: React.FC<{ compositor: WebGL2Compositor }> = ({ compositor }) => {
  const {
    getActiveComp,
    getSelectedLayer,
    updateLayer,
    copyEffect,
    pasteEffectToLayer,
    beginHistoryTransaction,
    commitHistoryTransaction,
  } = useEditorStore();
  const { favoritePresetIds, toggleFavoritePreset, showToast } = useAppStore();
  const comp = getActiveComp();
  const layer = getSelectedLayer();
  const xmlInputRef = useRef<HTMLInputElement>(null);
  const sliderDragActiveRef = useRef(false);

  const [tab, setTab] = useState<'stack' | 'browse'>(layer?.effects.length ? 'stack' : 'browse');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<EffectCategory | 'All' | 'Favourites'>('All');

  const filteredPresets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ALL_EFFECT_PRESETS.filter((p) => {
      if (category === 'Favourites' && !favoritePresetIds.includes(p.id)) return false;
      if (category !== 'All' && category !== 'Favourites' && p.category !== category) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.baseEffectId.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.tags.some((tg) => tg.includes(q))
      );
    }).slice(0, 60);
  }, [search, category, favoritePresetIds]);

  if (!layer) {
    return <p className="text-xs text-[var(--sf-text-muted)] py-4 text-center">Select a layer to add effects.</p>;
  }

  const applyPreset = (preset: EffectPreset) => {
    updateLayer(
      layer.id,
      (l) => {
        l.effects.push({
          id: uid('fx'),
          baseEffectId: preset.baseEffectId,
          presetName: preset.name,
          enabled: true,
          mix: 100,
          effectOnly: false,
          params: { ...preset.params },
        });
      },
      true,
      { label: `Apply ${preset.name}`, category: 'effect' }
    );
    setTab('stack');
    showToast(`Applied ${preset.name}`, 'success');
  };

  const handleImportXml = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseXmlToEffectStackAndKeyframes(
        text,
        comp?.width ?? 1080,
        comp?.height ?? 1920,
        layer.inTime,
        Math.max(0.5, layer.outTime - layer.inTime)
      );
      updateLayer(
        layer.id,
        (l) => {
          if (parsed.effects.length > 0) {
            l.effects.push(...parsed.effects);
          }
          for (const [prop, kfs] of Object.entries(parsed.keyframes)) {
            const existing = l.keyframes[prop] ?? [];
            l.keyframes[prop] = [...existing, ...kfs].sort((a, b) => a.time - b.time);
          }
        },
        true,
        { label: `Import XML (${parsed.effects.length} effects)`, category: 'effect' }
      );
      setTab('stack');
      const kfCount = Object.values(parsed.keyframes).reduce((acc, arr) => acc + arr.length, 0);
      showToast(
        `Imported ${parsed.effects.length} effect(s)${kfCount ? ` + ${kfCount} keyframes` : ''} from "${parsed.name}"`,
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to parse XML preset', 'error');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex gap-1 p-1 rounded-2xl bg-black/15 dark:bg-white/5 shrink-0">
          <button
            type="button"
            onClick={() => setTab('stack')}
            className={`min-h-[38px] px-3.5 rounded-xl text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 ${
              tab === 'stack' ? 'bg-[#7C5CFF] text-white' : 'text-[var(--sf-text-muted)]'
            }`}
          >
            Active ({layer.effects.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('browse')}
            className={`min-h-[38px] px-3.5 rounded-xl text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 ${
              tab === 'browse' ? 'bg-[#7C5CFF] text-white' : 'text-[var(--sf-text-muted)]'
            }`}
          >
            Browse ({ALL_EFFECT_PRESETS.length})
          </button>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <input
            ref={xmlInputRef}
            type="file"
            accept=".xml"
            onChange={handleImportXml}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => xmlInputRef.current?.click()}
            className="min-h-[38px] px-3 rounded-xl liquid-glass text-xs font-medium flex items-center gap-1.5 hover:border-[#3DE0FF]/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileCode2 className="w-3.5 h-3.5 text-[#3DE0FF]" />
            <span>Import XML</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (!pasteEffectToLayer(layer.id)) showToast('No effect copied', 'info');
            }}
            className="min-h-[38px] px-3 rounded-xl liquid-glass text-xs whitespace-nowrap shrink-0 cursor-pointer"
          >
            Paste Effect
          </button>
        </div>
      </div>

      {tab === 'stack' ? (
        layer.effects.length === 0 ? (
          <div className="text-center py-6 space-y-3">
            <p className="text-xs text-[var(--sf-text-muted)]">No effects on this layer yet.</p>
            <button
              type="button"
              onClick={() => setTab('browse')}
              className="min-h-[44px] px-4 rounded-2xl bg-[#7C5CFF] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Browse 700+ Presets</span>
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {layer.effects.map((fx, idx) => {
              const base = getBaseEffect(fx.baseEffectId);
              return (
                <div key={fx.id} className="rounded-2xl bg-black/15 dark:bg-white/5 p-3 space-y-2.5 border border-[var(--sf-border)]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold truncate">{fx.presetName}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          updateLayer(
                            layer.id,
                            (l) => {
                              const f = l.effects[idx];
                              if (f) f.enabled = !f.enabled;
                            },
                            true,
                            { label: `${fx.enabled ? 'Disable' : 'Enable'} ${fx.presetName}`, category: 'effect' }
                          )
                        }
                        aria-label="Toggle effect"
                        className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/10 cursor-pointer"
                      >
                        {fx.enabled ? <Eye className="w-3.5 h-3.5 text-[#3DE0FF]" /> : <EyeOff className="w-3.5 h-3.5 opacity-40" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (idx > 0) {
                            updateLayer(
                              layer.id,
                              (l) => {
                                const [m] = l.effects.splice(idx, 1);
                                l.effects.splice(idx - 1, 0, m);
                              },
                              true,
                              { label: `Reorder ${fx.presetName}`, category: 'effect' }
                            );
                          }
                        }}
                        aria-label="Move effect up"
                        className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/10 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (idx < layer.effects.length - 1) {
                            updateLayer(
                              layer.id,
                              (l) => {
                                const [m] = l.effects.splice(idx, 1);
                                l.effects.splice(idx + 1, 0, m);
                              },
                              true,
                              { label: `Reorder ${fx.presetName}`, category: 'effect' }
                            );
                          }
                        }}
                        aria-label="Move effect down"
                        className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/10 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          copyEffect(fx);
                          showToast('Effect copied', 'info');
                        }}
                        aria-label="Copy effect"
                        className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/10 cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateLayer(
                            layer.id,
                            (l) => {
                              l.effects.splice(idx, 1);
                            },
                            true,
                            { label: `Remove ${fx.presetName}`, category: 'effect' }
                          )
                        }
                        aria-label="Delete effect"
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {base?.params.map((p) => (
                    <label key={p.key} className="flex items-center gap-2 text-xs">
                      <span className="w-24 truncate text-[var(--sf-text-muted)]">{p.label}</span>
                      <input
                        type="range"
                        min={p.min}
                        max={p.max}
                        step={p.step}
                        value={fx.params[p.key] ?? p.defaultValue}
                        onPointerDown={() => {
                          sliderDragActiveRef.current = true;
                          beginHistoryTransaction(`Adjust ${fx.presetName} · ${p.label}`, 'effect');
                        }}
                        onPointerUp={() => {
                          sliderDragActiveRef.current = false;
                          commitHistoryTransaction();
                        }}
                        onPointerCancel={() => {
                          sliderDragActiveRef.current = false;
                          commitHistoryTransaction();
                        }}
                        onChange={(e) => {
                          const nextVal = Number(e.target.value);
                          const isDragging = sliderDragActiveRef.current;
                          updateLayer(
                            layer.id,
                            (l) => {
                              const f = l.effects[idx];
                              if (f) f.params[p.key] = nextVal;
                            },
                            !isDragging,
                            {
                              label: `Adjust ${fx.presetName} · ${p.label}`,
                              category: 'effect',
                              coalesceKey: `fx:${fx.id}:${p.key}`,
                            }
                          );
                        }}
                        className="flex-1 accent-[#7C5CFF]"
                      />
                      <span className="w-12 text-right font-mono-num">
                        {(fx.params[p.key] ?? p.defaultValue).toFixed(p.step < 1 ? 2 : 0)}
                      </span>
                    </label>
                  ))}

                  <div className="flex items-center gap-3 pt-1">
                    <label className="flex-1 flex items-center gap-2 text-xs">
                      <span className="text-[var(--sf-text-muted)]">Mix</span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={fx.mix}
                        onPointerDown={() => {
                          sliderDragActiveRef.current = true;
                          beginHistoryTransaction(`Adjust ${fx.presetName} · Mix`, 'effect');
                        }}
                        onPointerUp={() => {
                          sliderDragActiveRef.current = false;
                          commitHistoryTransaction();
                        }}
                        onPointerCancel={() => {
                          sliderDragActiveRef.current = false;
                          commitHistoryTransaction();
                        }}
                        onChange={(e) => {
                          const nextMix = Number(e.target.value);
                          const isDragging = sliderDragActiveRef.current;
                          updateLayer(
                            layer.id,
                            (l) => {
                              if (l.effects[idx]) l.effects[idx].mix = nextMix;
                            },
                            !isDragging,
                            {
                              label: `Adjust ${fx.presetName} · Mix`,
                              category: 'effect',
                              coalesceKey: `fx:${fx.id}:mix`,
                            }
                          );
                        }}
                        className="flex-1 accent-[#3DE0FF]"
                      />
                      <span className="font-mono-num w-9 text-right">{fx.mix}%</span>
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        updateLayer(
                          layer.id,
                          (l) => {
                            if (l.effects[idx]) l.effects[idx].effectOnly = !l.effects[idx].effectOnly;
                          },
                          true,
                          { label: `Toggle Effect Only · ${fx.presetName}`, category: 'effect' }
                        )
                      }
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] cursor-pointer ${
                        fx.effectOnly ? 'bg-[#3DE0FF] text-black font-medium' : 'bg-white/10'
                      }`}
                    >
                      Effect only
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : (
        <div className="space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[var(--sf-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Search ${ALL_EFFECT_PRESETS.length} presets (S_Sharpen, S_Shake, Glow...)`}
              className="w-full min-h-[42px] pl-9 pr-3 rounded-2xl bg-black/15 dark:bg-white/5 border border-[var(--sf-border)] text-xs"
            />
          </div>

          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {(['All', 'Favourites', ...EFFECT_CATEGORIES] as const).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCategory(c)}
                className={`min-h-[36px] px-3 rounded-xl text-xs whitespace-nowrap shrink-0 cursor-pointer ${
                  category === c ? 'bg-[#7C5CFF] text-white' : 'bg-black/15 dark:bg-white/5 text-[var(--sf-text-muted)]'
                }`}
              >
                {c}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-1">
            {filteredPresets.map((preset) => {
              const isFav = favoritePresetIds.includes(preset.id);
              return (
                <div
                  key={preset.id}
                  className="rounded-2xl bg-black/15 dark:bg-white/5 border border-[var(--sf-border)] p-2 flex items-center gap-2.5"
                >
                  <button
                    type="button"
                    onClick={() => applyPreset(preset)}
                    className="flex items-center gap-2.5 flex-1 min-w-0 text-left cursor-pointer"
                  >
                    <PresetThumb preset={preset} compositor={compositor} />
                    <div className="min-w-0">
                      <p className="text-xs font-medium truncate">{preset.name}</p>
                      <p className="text-[10px] text-[var(--sf-text-muted)] truncate">{preset.category}</p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleFavoritePreset(preset.id)}
                    aria-label="Favourite preset"
                    className="w-9 h-9 rounded-xl flex items-center justify-center hover:bg-white/10 shrink-0 cursor-pointer"
                  >
                    <Star className={`w-3.5 h-3.5 ${isFav ? 'text-amber-400 fill-amber-400' : 'text-[var(--sf-text-muted)]'}`} />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
