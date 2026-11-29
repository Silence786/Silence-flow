import React, { useMemo, useState } from 'react';
import { Maximize2, Plus, Trash2, X } from 'lucide-react';
import { useEditorStore } from '../../../store/useEditorStore';
import { EASING_PRESETS, evaluateKeyframes, sampleSpeedGraph, sortKeyframes } from '../../../engine/keyframeEvaluator';
import { formatPropertyLabel } from '../../../engine/historyManager';
import { BezierHandles } from '../../../types/editor';

export const GraphEditorModal: React.FC = () => {
  const {
    graphEditorOpen,
    setGraphEditorOpen,
    getActiveComp,
    getSelectedLayer,
    selectedPropertyPath,
    setSelectedPropertyPath,
    currentTime,
    addOrUpdateKeyframe,
    deleteKeyframe,
    updateLayer,
    beginHistoryTransaction,
    commitHistoryTransaction,
  } = useEditorStore();

  const comp = getActiveComp();
  const layer = getSelectedLayer();

  const [graphMode, setGraphMode] = useState<'value' | 'speed'>('value');
  const [snapGrid, setSnapGrid] = useState(true);
  const [selectedKfIds, setSelectedKfIds] = useState<string[]>([]);
  const [zoomFit, setZoomFit] = useState(1);

  const kfs = useMemo(
    () => sortKeyframes(layer?.keyframes[selectedPropertyPath] ?? []),
    [layer, selectedPropertyPath]
  );

  if (!graphEditorOpen || !comp || !layer) return null;

  const samples = sampleSpeedGraph(kfs, 0, comp.duration, 72, layer.loopMode);
  const minVal = Math.min(0, ...samples.map((s) => (graphMode === 'value' ? s.value : 0)));
  const maxVal = Math.max(100, ...samples.map((s) => (graphMode === 'value' ? s.value : s.speed)));
  const valSpan = Math.max(1, maxVal - minVal);

  const W = 680;
  const H = 300;
  const pad = 28;
  const toX = (t: number) => pad + ((t / Math.max(0.1, comp.duration)) * (W - pad * 2)) * zoomFit;
  const toY = (v: number) => H - pad - ((v - minVal) / valSpan) * (H - pad * 2);

  const pathD = samples
    .map((s, i) => `${i === 0 ? 'M' : 'L'} ${toX(s.time).toFixed(1)} ${toY(graphMode === 'value' ? s.value : s.speed).toFixed(1)}`)
    .join(' ');

  const primaryKf = kfs.find((k) => selectedKfIds.includes(k.id)) ?? kfs[0];
  const activeBezier: BezierHandles =
    primaryKf?.bezier ??
    EASING_PRESETS[
      primaryKf?.easing === 'bezier' ||
      primaryKf?.easing === 'step' ||
      primaryKf?.easing === 'bounce' ||
      primaryKf?.easing === 'elastic' ||
      !primaryKf
        ? 'easeInOut'
        : primaryKf.easing
    ];

  const handleDragBezierHandle = (which: 'h1' | 'h2', e: React.PointerEvent) => {
    if (!primaryKf) return;
    beginHistoryTransaction(`Edit Bezier Curve · ${formatPropertyLabel(selectedPropertyPath)}`, 'keyframe');
    const svgRect = (e.currentTarget.closest('svg') as SVGSVGElement).getBoundingClientRect();
    const boxSize = 140;
    const ox = svgRect.left + svgRect.width - boxSize - 24;
    const oy = svgRect.top + 24;

    const onMove = (ev: PointerEvent) => {
      let nx = Math.max(0.01, Math.min(0.99, (ev.clientX - ox) / boxSize));
      let ny = Math.max(-0.4, Math.min(1.4, 1 - (ev.clientY - oy) / boxSize));
      if (snapGrid) {
        nx = Math.round(nx * 20) / 20;
        ny = Math.round(ny * 20) / 20;
      }
      updateLayer(layer.id, (l) => {
        const target = l.keyframes[selectedPropertyPath]?.find((x) => x.id === primaryKf.id);
        if (!target) return;
        const cur = target.bezier ?? { ...activeBezier };
        target.easing = 'bezier';
        target.bezier = which === 'h1' ? { ...cur, x1: nx, y1: ny } : { ...cur, x2: nx, y2: ny };
      }, false);
    };
    const onUp = () => {
      commitHistoryTransaction();
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#07070A]/95 backdrop-blur-xl flex flex-col p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-white/10">
        <div className="flex items-center gap-2">
          <h2 className="text-base font-semibold text-white">Graph Editor</h2>
          <select
            value={selectedPropertyPath}
            onChange={(e) => setSelectedPropertyPath(e.target.value)}
            className="min-h-[38px] px-2.5 rounded-xl bg-white/10 text-xs text-white"
          >
            <option value="transform.x" className="bg-[#14141C]">Pos X</option>
            <option value="transform.y" className="bg-[#14141C]">Pos Y</option>
            <option value="transform.scaleX" className="bg-[#14141C]">Scale X</option>
            <option value="transform.rotation" className="bg-[#14141C]">Rotation</option>
            <option value="opacity" className="bg-[#14141C]">Opacity</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex p-1 rounded-xl bg-white/10 text-xs">
            <button
              type="button"
              onClick={() => setGraphMode('value')}
              className={`px-3 py-1.5 rounded-lg cursor-pointer ${graphMode === 'value' ? 'bg-[#7C5CFF] text-white' : 'text-white/70'}`}
            >
              Value
            </button>
            <button
              type="button"
              onClick={() => setGraphMode('speed')}
              className={`px-3 py-1.5 rounded-lg cursor-pointer ${graphMode === 'speed' ? 'bg-[#7C5CFF] text-white' : 'text-white/70'}`}
            >
              Speed
            </button>
          </div>
          <button
            type="button"
            onClick={() => setSnapGrid((s) => !s)}
            className={`min-h-[38px] px-3 rounded-xl text-xs cursor-pointer ${snapGrid ? 'bg-[#3DE0FF] text-black font-medium' : 'bg-white/10 text-white'}`}
          >
            Snap
          </button>
          <button
            type="button"
            onClick={() => setZoomFit(1)}
            aria-label="Zoom to fit"
            className="min-h-[38px] px-3 rounded-xl bg-white/10 text-xs text-white flex items-center gap-1 cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span>Fit</span>
          </button>
          <button
            type="button"
            onClick={() => setGraphEditorOpen(false)}
            aria-label="Close graph editor"
            className="min-w-[40px] min-h-[40px] rounded-xl bg-white/10 flex items-center justify-center text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center py-4 overflow-hidden">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-4xl h-full max-h-[65vh] rounded-3xl liquid-glass">
          {/* Grid Lines */}
          {[0.25, 0.5, 0.75].map((f) => (
            <line
              key={f}
              x1={pad}
              x2={W - pad}
              y1={pad + f * (H - pad * 2)}
              y2={pad + f * (H - pad * 2)}
              stroke="rgba(255,255,255,0.08)"
              strokeDasharray="4 4"
            />
          ))}

          {/* Playhead */}
          <line x1={toX(currentTime)} x2={toX(currentTime)} y1={pad} y2={H - pad} stroke="#3DE0FF" strokeWidth={1.5} />

          {/* Curve */}
          <path d={pathD} fill="none" stroke="#7C5CFF" strokeWidth={3} />

          {/* Keyframe Nodes */}
          {kfs.map((k) => {
            const selected = selectedKfIds.includes(k.id);
            return (
              <circle
                key={k.id}
                cx={toX(k.time)}
                cy={toY(graphMode === 'value' ? k.value : 0)}
                r={selected ? 7 : 5}
                fill={selected ? '#3DE0FF' : '#FFFFFF'}
                stroke="#7C5CFF"
                strokeWidth={2}
                className="cursor-pointer"
                onClick={(e) => {
                  if (e.shiftKey) {
                    setSelectedKfIds((ids) => (ids.includes(k.id) ? ids.filter((x) => x !== k.id) : [...ids, k.id]));
                  } else {
                    setSelectedKfIds([k.id]);
                  }
                }}
              />
            );
          })}

          {/* Interactive Cubic-Bezier Curve Inspector Box (top-right inside SVG) */}
          {primaryKf && (
            <g transform={`translate(${W - 164}, 24)`}>
              <rect width={140} height={140} rx={12} fill="rgba(7,7,10,0.8)" stroke="rgba(255,255,255,0.18)" />
              <path
                d={`M 0 140 C ${activeBezier.x1 * 140} ${(1 - activeBezier.y1) * 140}, ${activeBezier.x2 * 140} ${(1 - activeBezier.y2) * 140}, 140 0`}
                fill="none"
                stroke="#3DE0FF"
                strokeWidth={2.5}
              />
              <line x1={0} y1={140} x2={activeBezier.x1 * 140} y2={(1 - activeBezier.y1) * 140} stroke="rgba(255,255,255,0.4)" />
              <line x1={140} y1={0} x2={activeBezier.x2 * 140} y2={(1 - activeBezier.y2) * 140} stroke="rgba(255,255,255,0.4)" />
              <circle
                cx={activeBezier.x1 * 140}
                cy={(1 - activeBezier.y1) * 140}
                r={7}
                fill="#7C5CFF"
                stroke="#fff"
                className="cursor-grab"
                onPointerDown={(e) => handleDragBezierHandle('h1', e)}
              />
              <circle
                cx={activeBezier.x2 * 140}
                cy={(1 - activeBezier.y2) * 140}
                r={7}
                fill="#3DE0FF"
                stroke="#fff"
                className="cursor-grab"
                onPointerDown={(e) => handleDragBezierHandle('h2', e)}
              />
            </g>
          )}
        </svg>
      </div>

      <div className="flex items-center justify-between gap-3 pt-3 border-t border-white/10 text-xs text-white/75">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const baseVal =
                selectedPropertyPath === 'transform.x'
                  ? layer.transform.x
                  : selectedPropertyPath === 'transform.y'
                    ? layer.transform.y
                    : selectedPropertyPath === 'transform.scaleX'
                      ? layer.transform.scaleX
                      : selectedPropertyPath === 'transform.scaleY'
                        ? layer.transform.scaleY
                        : selectedPropertyPath === 'transform.rotation'
                          ? layer.transform.rotation
                          : layer.opacity;
              const evaluated = evaluateKeyframes(
                layer.keyframes[selectedPropertyPath],
                currentTime,
                baseVal,
                layer.loopMode
              );
              addOrUpdateKeyframe(layer.id, selectedPropertyPath, currentTime, evaluated, 'easeInOut');
            }}
            className="min-h-[40px] px-3.5 rounded-xl bg-[#7C5CFF] text-white font-medium flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Point @ Playhead</span>
          </button>
          {primaryKf && (
            <button
              type="button"
              onClick={() => deleteKeyframe(layer.id, selectedPropertyPath, primaryKf.id)}
              className="min-h-[40px] px-3.5 rounded-xl bg-rose-500/20 text-rose-300 flex items-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete Selected</span>
            </button>
          )}
        </div>
        <span className="font-mono-num">
          {primaryKf ? `Bezier(${activeBezier.x1.toFixed(2)}, ${activeBezier.y1.toFixed(2)}, ${activeBezier.x2.toFixed(2)}, ${activeBezier.y2.toFixed(2)})` : 'Add 2+ keyframes to edit curve'}
        </span>
      </div>
    </div>
  );
};
