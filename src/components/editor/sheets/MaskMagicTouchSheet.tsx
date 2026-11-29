import React from 'react';
import { Copy, Plus, Sparkles, Trash2, Wand2 } from 'lucide-react';
import { useEditorStore } from '../../../store/useEditorStore';
import { useAppStore } from '../../../store/useAppStore';
import { uid } from '../../../engine/projectMigration';
import { t } from '../../../i18n/translations';

export const MaskMagicTouchSheet: React.FC = () => {
  const {
    getActiveComp,
    getSelectedLayer,
    selectedMaskId,
    selectMask,
    addMask,
    updateLayer,
    setMagicTouchOpen,
  } = useEditorStore();
  const { settings, remoteFlags } = useAppStore();
  const lang = settings.language;

  const comp = getActiveComp();
  const layer = getSelectedLayer();

  if (!comp || !layer) {
    return <p className="text-xs text-[var(--sf-text-muted)] py-4 text-center">Select a layer first.</p>;
  }

  const activeMask = layer.masks.find((m) => m.id === selectedMaskId) ?? layer.masks[0] ?? null;

  const handleAddMask = (shape: 'rectangle' | 'oval' | 'freePath') => {
    const mask = {
      id: uid('msk'),
      name: `${shape === 'oval' ? 'Oval' : shape === 'freePath' ? 'Free Path' : 'Rectangle'} Mask`,
      shape,
      mode: 'add' as const,
      x: comp.width / 2,
      y: comp.height / 2,
      width: comp.width * 0.5,
      height: comp.height * 0.35,
      rotation: 0,
      feather: 12,
      opacity: 100,
      expansion: 0,
      invert: false,
      points:
        shape === 'freePath'
          ? [
              { id: 'p1', x: comp.width * 0.3, y: comp.height * 0.35, inX: 0, inY: 0, outX: 0, outY: 0, corner: true },
              { id: 'p2', x: comp.width * 0.7, y: comp.height * 0.35, inX: 0, inY: 0, outX: 0, outY: 0, corner: true },
              { id: 'p3', x: comp.width * 0.5, y: comp.height * 0.68, inX: 0, inY: 0, outX: 0, outY: 0, corner: true },
            ]
          : [],
    };
    addMask(layer.id, mask);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => handleAddMask('rectangle')}
          className="min-h-[40px] px-3 rounded-xl bg-white/10 hover:bg-white/15 text-xs flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5 text-[#3DE0FF]" />
          <span>Rect Mask</span>
        </button>
        <button
          type="button"
          onClick={() => handleAddMask('oval')}
          className="min-h-[40px] px-3 rounded-xl bg-white/10 hover:bg-white/15 text-xs flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5 text-[#3DE0FF]" />
          <span>Oval Mask</span>
        </button>
        <button
          type="button"
          onClick={() => handleAddMask('freePath')}
          className="min-h-[40px] px-3 rounded-xl bg-white/10 hover:bg-white/15 text-xs flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5 text-[#3DE0FF]" />
          <span>Free Path</span>
        </button>
        {remoteFlags.enableMagicTouch && (
          <button
            type="button"
            onClick={() => setMagicTouchOpen(true)}
            className="min-h-[40px] px-3.5 rounded-xl bg-[#7C5CFF] text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer"
          >
            <Wand2 className="w-3.5 h-3.5" />
            <span>Magic Touch</span>
          </button>
        )}
      </div>

      {/* Track Matte Selector */}
      <label className="flex items-center justify-between gap-3 text-xs">
        <span className="text-[var(--sf-text-muted)]">Track Matte (use layer above)</span>
        <select
          value={layer.trackMatteMode}
          onChange={(e) =>
            updateLayer(layer.id, (l) => {
              l.trackMatteMode = e.target.value as typeof l.trackMatteMode;
            })
          }
          className="min-h-[38px] px-2.5 rounded-xl bg-black/20 border border-[var(--sf-border)] text-xs"
        >
          <option value="none" className="bg-[#14141C]">None</option>
          <option value="alpha" className="bg-[#14141C]">Alpha Matte</option>
          <option value="alphaInverted" className="bg-[#14141C]">Alpha Inverted</option>
          <option value="luma" className="bg-[#14141C]">Luma Matte</option>
          <option value="lumaInverted" className="bg-[#14141C]">Luma Inverted</option>
        </select>
      </label>

      {/* Mask Selector & Editor */}
      {layer.masks.length === 0 ? (
        <div className="rounded-2xl bg-black/15 dark:bg-white/5 p-4 text-center text-xs text-[var(--sf-text-muted)] flex items-center justify-center gap-2">
          <Sparkles className="w-4 h-4 text-[#3DE0FF]" />
          <span>{t(lang, 'addOrPickMask')}</span>
        </div>
      ) : (
        <>
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {layer.masks.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => selectMask(m.id)}
                className={`min-h-[36px] px-3 rounded-xl text-xs whitespace-nowrap shrink-0 cursor-pointer ${
                  activeMask?.id === m.id ? 'bg-[#3DE0FF] text-black font-medium' : 'bg-white/10'
                }`}
              >
                {m.name}
              </button>
            ))}
          </div>

          {activeMask && (
            <div className="rounded-2xl bg-black/15 dark:bg-white/5 p-3.5 space-y-3 border border-[var(--sf-border)]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex gap-1">
                  {(['add', 'subtract', 'intersect'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() =>
                        updateLayer(layer.id, (l) => {
                          const target = l.masks.find((x) => x.id === activeMask.id);
                          if (target) target.mode = mode;
                        })
                      }
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] capitalize cursor-pointer ${
                        activeMask.mode === mode ? 'bg-[#7C5CFF] text-white' : 'bg-white/5'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      updateLayer(layer.id, (l) => {
                        const target = l.masks.find((x) => x.id === activeMask.id);
                        if (target) target.invert = !target.invert;
                      })
                    }
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] cursor-pointer ${
                      activeMask.invert ? 'bg-[#3DE0FF] text-black font-medium' : 'bg-white/5'
                    }`}
                  >
                    Invert
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      addMask(layer.id, {
                        ...structuredClone(activeMask),
                        id: uid('msk'),
                        name: `${activeMask.name} Copy`,
                      })
                    }
                    aria-label="Duplicate mask"
                    className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/10 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateLayer(layer.id, (l) => {
                        l.masks = l.masks.filter((x) => x.id !== activeMask.id);
                      })
                    }
                    aria-label="Delete mask"
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                <label className="space-y-1">
                  <span className="text-[var(--sf-text-muted)]">Feather ({activeMask.feather}px)</span>
                  <input
                    type="range"
                    min={0}
                    max={80}
                    value={activeMask.feather}
                    onChange={(e) =>
                      updateLayer(layer.id, (l) => {
                        const tMask = l.masks.find((x) => x.id === activeMask.id);
                        if (tMask) tMask.feather = Number(e.target.value);
                      })
                    }
                    className="w-full accent-[#7C5CFF]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[var(--sf-text-muted)]">Opacity ({activeMask.opacity}%)</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={activeMask.opacity}
                    onChange={(e) =>
                      updateLayer(layer.id, (l) => {
                        const tMask = l.masks.find((x) => x.id === activeMask.id);
                        if (tMask) tMask.opacity = Number(e.target.value);
                      })
                    }
                    className="w-full accent-[#3DE0FF]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[var(--sf-text-muted)]">Expand ({activeMask.expansion}px)</span>
                  <input
                    type="range"
                    min={-80}
                    max={80}
                    value={activeMask.expansion}
                    onChange={(e) =>
                      updateLayer(layer.id, (l) => {
                        const tMask = l.masks.find((x) => x.id === activeMask.id);
                        if (tMask) tMask.expansion = Number(e.target.value);
                      })
                    }
                    className="w-full accent-[#7C5CFF]"
                  />
                </label>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
