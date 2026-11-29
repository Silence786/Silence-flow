import React, { useRef } from 'react';
import { Diamond } from 'lucide-react';
import { useEditorStore } from '../../../store/useEditorStore';
import { BlendMode } from '../../../types/editor';
import { resolveLayerTransform } from '../../../engine/webglCompositor';

const BLEND_MODES: BlendMode[] = [
  'normal',
  'darken',
  'multiply',
  'colorBurn',
  'linearBurn',
  'lighten',
  'screen',
  'colorDodge',
  'linearDodge',
  'overlay',
  'softLight',
  'hardLight',
  'difference',
  'exclusion',
  'hue',
  'saturation',
  'color',
  'luminosity',
  'brightest',
  'darkest',
];

export const BlendSheet: React.FC = () => {
  const {
    getActiveComp,
    getSelectedLayer,
    currentTime,
    updateLayer,
    setAnimatedProperty,
    toggleStopwatch,
    stopwatchArmed,
    beginHistoryTransaction,
    commitHistoryTransaction,
  } = useEditorStore();
  const sliderDragRef = useRef(false);

  const comp = getActiveComp();
  const layer = getSelectedLayer();
  if (!comp || !layer) {
    return <p className="text-xs text-[var(--sf-text-muted)] py-4 text-center">Select a layer first.</p>;
  }

  const idx = comp.layers.findIndex((l) => l.id === layer.id);
  const opacityVal = resolveLayerTransform(layer, idx, currentTime, comp).opacity;
  const armed = Boolean(stopwatchArmed[`${layer.id}:opacity`]);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => toggleStopwatch(layer.id, 'opacity', opacityVal)}
          aria-label="Toggle opacity keyframe"
          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 cursor-pointer ${
            armed || layer.keyframes['opacity']?.length ? 'bg-[#3DE0FF]/20 text-[#3DE0FF]' : 'bg-white/5'
          }`}
        >
          <Diamond className="w-3.5 h-3.5" />
        </button>
        <span className="text-xs w-20">Opacity</span>
        <input
          type="range"
          min={0}
          max={100}
          value={Math.round(opacityVal)}
          onPointerDown={() => {
            sliderDragRef.current = true;
            const isKf = armed || Boolean(layer.keyframes['opacity']?.length);
            beginHistoryTransaction(
              isKf ? 'Keyframe Opacity' : 'Adjust Opacity',
              isKf ? 'keyframe' : 'layer'
            );
          }}
          onPointerUp={() => {
            sliderDragRef.current = false;
            commitHistoryTransaction();
          }}
          onPointerCancel={() => {
            sliderDragRef.current = false;
            commitHistoryTransaction();
          }}
          onChange={(e) =>
            setAnimatedProperty(layer.id, 'opacity', Number(e.target.value), !sliderDragRef.current, true)
          }
          className="flex-1 accent-[#7C5CFF]"
        />
        <span className="font-mono-num text-xs w-10 text-right">{Math.round(opacityVal)}%</span>
      </div>

      <label className="flex items-center gap-3 text-xs">
        <span className="w-28 text-[var(--sf-text-muted)]">Blend Strength</span>
        <input
          type="range"
          min={0}
          max={100}
          value={layer.blendStrength}
          onPointerDown={() => {
            sliderDragRef.current = true;
            beginHistoryTransaction('Adjust Blend Strength', 'layer');
          }}
          onPointerUp={() => {
            sliderDragRef.current = false;
            commitHistoryTransaction();
          }}
          onPointerCancel={() => {
            sliderDragRef.current = false;
            commitHistoryTransaction();
          }}
          onChange={(e) =>
            updateLayer(
              layer.id,
              (l) => {
                l.blendStrength = Number(e.target.value);
              },
              !sliderDragRef.current,
              { label: 'Adjust Blend Strength', category: 'layer', coalesceKey: `blend:${layer.id}` }
            )
          }
          className="flex-1 accent-[#3DE0FF]"
        />
        <span className="font-mono-num w-10 text-right">{layer.blendStrength}%</span>
      </label>

      <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
        {BLEND_MODES.map((m) => (
          <button
            key={m}
            type="button"
            onClick={() =>
              updateLayer(
                layer.id,
                (l) => {
                  l.blendMode = m;
                },
                true,
                { label: `Blend mode: ${m}`, category: 'layer' }
              )
            }
            className={`min-h-[38px] px-2 rounded-xl text-[11px] capitalize truncate cursor-pointer ${
              layer.blendMode === m
                ? 'bg-[#7C5CFF] text-white font-medium'
                : 'bg-black/15 dark:bg-white/5 text-[var(--sf-text-muted)]'
            }`}
          >
            {m.replace(/([A-Z])/g, ' $1')}
          </button>
        ))}
      </div>
    </div>
  );
};
