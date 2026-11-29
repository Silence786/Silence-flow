import React, { useRef } from 'react';
import {
  Copy,
  Diamond,
  FlipHorizontal,
  FlipVertical,
  Link2,
  Link2Off,
  Plus,
  Trash2,
} from 'lucide-react';
import { useEditorStore } from '../../../store/useEditorStore';
import { useAppStore } from '../../../store/useAppStore';
import { ShapeKind } from '../../../types/editor';
import { resolveLayerTransform } from '../../../engine/webglCompositor';
import { formatPropertyLabel } from '../../../engine/historyManager';

const SHAPE_KINDS: Array<{ id: ShapeKind; label: string }> = [
  { id: 'oval', label: 'Oval' },
  { id: 'rect', label: 'Rect' },
  { id: 'roundedRect', label: 'Rounded' },
  { id: 'polygon', label: 'Polygon' },
  { id: 'star', label: 'Star' },
  { id: 'hexagon', label: 'Hexagon' },
  { id: 'octagon', label: 'Octagon' },
  { id: 'parallelogram', label: 'Slant' },
  { id: 'line', label: 'Line' },
  { id: 'bezier', label: 'Bezier Path' },
];

export const LayerInspectorSheet: React.FC = () => {
  const {
    getActiveComp,
    getSelectedLayer,
    currentTime,
    stopwatchArmed,
    toggleStopwatch,
    setAnimatedProperty,
    updateLayer,
    copyLayer,
    pasteLayer,
    activeTool,
    setActiveTool,
    beginHistoryTransaction,
    commitHistoryTransaction,
  } = useEditorStore();
  const { showToast } = useAppStore();
  const sliderDragRef = useRef(false);

  const comp = getActiveComp();
  const layer = getSelectedLayer();
  if (!comp || !layer) {
    return <p className="text-xs text-[var(--sf-text-muted)] py-4 text-center">Select a layer first.</p>;
  }

  const idx = comp.layers.findIndex((l) => l.id === layer.id);
  const resolved = resolveLayerTransform(layer, idx, currentTime, comp);
  const groups = comp.layers.filter((l) => l.type === 'group' && l.id !== layer.id);

  const renderNumberRow = (
    label: string,
    propPath: string,
    val: number,
    min: number,
    max: number,
    step = 1
  ) => {
    const armed = Boolean(stopwatchArmed[`${layer.id}:${propPath}`]);
    const hasKf = Boolean(layer.keyframes[propPath]?.length);
    return (
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => toggleStopwatch(layer.id, propPath, val)}
          aria-label={`Toggle keyframe stopwatch for ${label}`}
          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 cursor-pointer ${
            armed || hasKf ? 'bg-[#3DE0FF]/20 text-[#3DE0FF]' : 'bg-white/5 text-[var(--sf-text-muted)]'
          }`}
        >
          <Diamond className={`w-3.5 h-3.5 ${armed || hasKf ? 'fill-[#3DE0FF]' : ''}`} />
        </button>
        <span className="text-xs w-16 shrink-0">{label}</span>
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={val}
          onPointerDown={() => {
            sliderDragRef.current = true;
            const isKf = armed || hasKf;
            beginHistoryTransaction(
              isKf ? `Keyframe ${formatPropertyLabel(propPath)}` : `Adjust ${formatPropertyLabel(propPath)}`,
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
            setAnimatedProperty(layer.id, propPath, Number(e.target.value), !sliderDragRef.current, true)
          }
          className="flex-1 accent-[#7C5CFF]"
        />
        <span className="text-xs font-mono-num w-14 text-right shrink-0">{val.toFixed(step < 1 ? 2 : 0)}</span>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <input
          type="text"
          value={layer.name}
          onChange={(e) => updateLayer(layer.id, (l) => { l.name = e.target.value; })}
          className="flex-1 min-h-[40px] px-3 rounded-xl bg-black/15 dark:bg-white/5 border border-[var(--sf-border)] text-sm font-medium"
        />
        <button
          type="button"
          onClick={() => {
            copyLayer(layer.id);
            showToast('Layer copied', 'info');
          }}
          className="min-h-[40px] px-3 rounded-xl liquid-glass text-xs flex items-center gap-1.5 cursor-pointer"
        >
          <Copy className="w-3.5 h-3.5" />
          <span>Copy</span>
        </button>
        <button
          type="button"
          onClick={() => {
            if (!pasteLayer()) showToast('Clipboard empty', 'info');
          }}
          className="min-h-[40px] px-3 rounded-xl liquid-glass text-xs cursor-pointer"
        >
          Paste
        </button>
      </div>

      {/* Transform Controls */}
      <div className="space-y-2.5">
        {renderNumberRow('Pos X', 'transform.x', resolved.transform.x, -400, comp.width + 400, 1)}
        {renderNumberRow('Pos Y', 'transform.y', resolved.transform.y, -400, comp.height + 400, 1)}
        <div className="flex items-center justify-between">
          <span className="text-xs text-[var(--sf-text-muted)]">Scale Link & Flip</span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => updateLayer(layer.id, (l) => { l.transform.linkScale = !l.transform.linkScale; })}
              aria-label="Toggle scale X/Y link"
              className={`min-h-[38px] px-2.5 rounded-xl text-xs flex items-center gap-1 cursor-pointer ${
                layer.transform.linkScale ? 'bg-[#7C5CFF] text-white' : 'bg-white/5'
              }`}
            >
              {layer.transform.linkScale ? <Link2 className="w-3.5 h-3.5" /> : <Link2Off className="w-3.5 h-3.5" />}
              <span>Link</span>
            </button>
            <button
              type="button"
              onClick={() => updateLayer(layer.id, (l) => { l.transform.flipX = !l.transform.flipX; })}
              aria-label="Flip horizontal"
              className={`w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer ${
                layer.transform.flipX ? 'bg-[#3DE0FF]/25 text-[#3DE0FF]' : 'bg-white/5'
              }`}
            >
              <FlipHorizontal className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => updateLayer(layer.id, (l) => { l.transform.flipY = !l.transform.flipY; })}
              aria-label="Flip vertical"
              className={`w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer ${
                layer.transform.flipY ? 'bg-[#3DE0FF]/25 text-[#3DE0FF]' : 'bg-white/5'
              }`}
            >
              <FlipVertical className="w-4 h-4" />
            </button>
          </div>
        </div>
        {renderNumberRow('Scale X', 'transform.scaleX', resolved.transform.scaleX, 0.05, 4, 0.02)}
        {!layer.transform.linkScale &&
          renderNumberRow('Scale Y', 'transform.scaleY', resolved.transform.scaleY, 0.05, 4, 0.02)}
        {renderNumberRow('Rotate', 'transform.rotation', resolved.transform.rotation, -360, 360, 1)}
      </div>

      {/* Fade In / Fade Out & Motion Blur */}
      <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[var(--sf-border)]">
        <label className="space-y-1">
          <span className="text-xs text-[var(--sf-text-muted)]">Fade In ({layer.fadeIn.toFixed(1)}s)</span>
          <input
            type="range"
            min={0}
            max={3}
            step={0.1}
            value={layer.fadeIn}
            onChange={(e) => updateLayer(layer.id, (l) => { l.fadeIn = Number(e.target.value); })}
            className="w-full accent-[#3DE0FF]"
          />
        </label>
        <label className="space-y-1">
          <span className="text-xs text-[var(--sf-text-muted)]">Fade Out ({layer.fadeOut.toFixed(1)}s)</span>
          <input
            type="range"
            min={0}
            max={3}
            step={0.1}
            value={layer.fadeOut}
            onChange={(e) => updateLayer(layer.id, (l) => { l.fadeOut = Number(e.target.value); })}
            className="w-full accent-[#3DE0FF]"
          />
        </label>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--sf-border)]">
        <button
          type="button"
          onClick={() => updateLayer(layer.id, (l) => { l.motionBlur = !l.motionBlur; })}
          className={`min-h-[40px] px-3 rounded-xl text-xs font-medium cursor-pointer ${
            layer.motionBlur ? 'bg-[#7C5CFF] text-white' : 'bg-white/5'
          }`}
        >
          Motion Blur {layer.motionBlur ? 'On' : 'Off'}
        </button>

        <button
          type="button"
          onClick={() => updateLayer(layer.id, (l) => { l.solo = !l.solo; })}
          className={`min-h-[40px] px-3 rounded-xl text-xs font-medium cursor-pointer ${
            layer.solo ? 'bg-[#3DE0FF] text-black' : 'bg-white/5'
          }`}
        >
          Solo {layer.solo ? 'Active' : 'Off'}
        </button>

        {groups.length > 0 && (
          <select
            value={layer.parentGroupId ?? ''}
            onChange={(e) => updateLayer(layer.id, (l) => { l.parentGroupId = e.target.value || null; })}
            className="min-h-[40px] px-2.5 rounded-xl bg-black/20 border border-[var(--sf-border)] text-xs"
          >
            <option value="">No Parent Group</option>
            {groups.map((g) => (
              <option key={g.id} value={g.id}>
                Parent: {g.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Shape & Vector Pen Controls */}
      {(layer.type === 'shape' || layer.type === 'vector') && layer.shape && (
        <div className="space-y-3 pt-2 border-t border-[var(--sf-border)]">
          <div className="flex flex-wrap gap-1.5">
            {SHAPE_KINDS.map((k) => (
              <button
                key={k.id}
                type="button"
                onClick={() =>
                  updateLayer(layer.id, (l) => {
                    if (l.shape) l.shape.kind = k.id;
                  })
                }
                className={`min-h-[36px] px-2.5 rounded-xl text-[11px] cursor-pointer ${
                  layer.shape?.kind === k.id ? 'bg-[#7C5CFF] text-white' : 'bg-white/5'
                }`}
              >
                {k.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTool(activeTool === 'penAdd' ? 'select' : 'penAdd')}
              className={`min-h-[38px] px-3 rounded-xl text-xs flex items-center gap-1 cursor-pointer ${
                activeTool === 'penAdd' ? 'bg-[#3DE0FF] text-black font-medium' : 'bg-white/5'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tap Canvas to Add Bezier Point</span>
            </button>
            {layer.shape.points.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  updateLayer(layer.id, (l) => {
                    l.shape?.points.pop();
                  })
                }
                className="min-h-[38px] px-3 rounded-xl bg-rose-500/15 text-rose-400 text-xs flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Point</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="flex items-center gap-2 text-xs">
              <span>Fill</span>
              <input
                type="color"
                value={layer.shape.fillColor}
                onChange={(e) => updateLayer(layer.id, (l) => { if (l.shape) l.shape.fillColor = e.target.value; })}
                className="w-8 h-8 rounded bg-transparent border-0"
              />
              <input
                type="color"
                value={layer.shape.fillColor2}
                onChange={(e) => updateLayer(layer.id, (l) => { if (l.shape) l.shape.fillColor2 = e.target.value; })}
                className="w-8 h-8 rounded bg-transparent border-0"
              />
            </label>
            <label className="flex items-center gap-2 text-xs">
              <span>Stroke</span>
              <input
                type="color"
                value={layer.shape.strokeColor}
                onChange={(e) => updateLayer(layer.id, (l) => { if (l.shape) l.shape.strokeColor = e.target.value; })}
                className="w-8 h-8 rounded bg-transparent border-0"
              />
              <input
                type="range"
                min={0}
                max={24}
                value={layer.shape.strokeWidth}
                onChange={(e) => updateLayer(layer.id, (l) => { if (l.shape) l.shape.strokeWidth = Number(e.target.value); })}
                className="flex-1 accent-[#7C5CFF]"
              />
            </label>
          </div>

          {renderNumberRow('Trim End', 'shape.trimEnd', layer.shape.trimEnd, 0, 100, 1)}
        </div>
      )}

      {/* Solid / Gradient */}
      {(layer.type === 'solid' || layer.type === 'gradient') && layer.solid && (
        <div className="flex items-center gap-3 pt-2 border-t border-[var(--sf-border)]">
          <input
            type="color"
            value={layer.solid.color}
            onChange={(e) => updateLayer(layer.id, (l) => { if (l.solid) l.solid.color = e.target.value; })}
            className="w-10 h-10 rounded-xl bg-transparent border-0"
          />
          {layer.type === 'gradient' && (
            <>
              <input
                type="color"
                value={layer.solid.color2}
                onChange={(e) => updateLayer(layer.id, (l) => { if (l.solid) l.solid.color2 = e.target.value; })}
                className="w-10 h-10 rounded-xl bg-transparent border-0"
              />
              <button
                type="button"
                onClick={() =>
                  updateLayer(layer.id, (l) => {
                    if (l.solid) l.solid.gradientType = l.solid.gradientType === 'linear' ? 'radial' : 'linear';
                  })
                }
                className="min-h-[40px] px-3 rounded-xl bg-white/10 text-xs capitalize cursor-pointer"
              >
                {layer.solid.gradientType}
              </button>
            </>
          )}
        </div>
      )}

      {/* Camera 3D */}
      {layer.type === 'camera' && layer.camera && (
        <div className="space-y-2 pt-2 border-t border-[var(--sf-border)]">
          <label className="flex items-center gap-3 text-xs">
            <span className="w-20">Zoom ({layer.camera.zoom.toFixed(2)}×)</span>
            <input
              type="range"
              min={0.3}
              max={3}
              step={0.05}
              value={layer.camera.zoom}
              onChange={(e) => updateLayer(layer.id, (l) => { if (l.camera) l.camera.zoom = Number(e.target.value); })}
              className="flex-1 accent-[#3DE0FF]"
            />
          </label>
        </div>
      )}

      {/* Lens Layer */}
      {layer.type === 'lens' && layer.lens && (
        <div className="space-y-2 pt-2 border-t border-[var(--sf-border)]">
          <label className="flex items-center gap-3 text-xs">
            <span className="w-24">Intensity</span>
            <input
              type="range"
              min={0}
              max={1.5}
              step={0.05}
              value={layer.lens.intensity}
              onChange={(e) => updateLayer(layer.id, (l) => { if (l.lens) l.lens.intensity = Number(e.target.value); })}
              className="flex-1 accent-[#7C5CFF]"
            />
          </label>
          <label className="flex items-center gap-3 text-xs">
            <span className="w-24">Hue ({layer.lens.hue}°)</span>
            <input
              type="range"
              min={0}
              max={360}
              value={layer.lens.hue}
              onChange={(e) => updateLayer(layer.id, (l) => { if (l.lens) l.lens.hue = Number(e.target.value); })}
              className="flex-1 accent-[#3DE0FF]"
            />
          </label>
        </div>
      )}
    </div>
  );
};
