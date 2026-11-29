import React, { useState } from 'react';
import { Activity, Copy, Diamond, Plus, Sparkles, Trash2 } from 'lucide-react';
import { useEditorStore } from '../../../store/useEditorStore';
import { useAppStore } from '../../../store/useAppStore';
import { AnimatorPresetType, EasingType, LoopMode } from '../../../types/editor';
import { validateExpressionSyntax } from '../../../engine/expressionSandbox';
import { formatPropertyLabel } from '../../../engine/historyManager';
import { uid } from '../../../engine/projectMigration';
import { t } from '../../../i18n/translations';

const PROPS = [
  { path: 'transform.x', label: 'Position X' },
  { path: 'transform.y', label: 'Position Y' },
  { path: 'transform.scaleX', label: 'Scale X' },
  { path: 'transform.scaleY', label: 'Scale Y' },
  { path: 'transform.rotation', label: 'Rotation' },
  { path: 'opacity', label: 'Opacity' },
  { path: 'shape.trimEnd', label: 'Trim Path End' },
];

const EASINGS: EasingType[] = [
  'linear',
  'ease',
  'easeIn',
  'easeOut',
  'easeInOut',
  'overshoot',
  'bounce',
  'elastic',
  'step',
];

const ANIMATOR_TYPES: AnimatorPresetType[] = [
  'fade',
  'slide',
  'scalePop',
  'typewriter',
  'wave',
  'shake',
  'spin',
];

export const KeyframeSheet: React.FC = () => {
  const {
    getSelectedLayer,
    selectedPropertyPath,
    setSelectedPropertyPath,
    currentTime,
    addOrUpdateKeyframe,
    deleteKeyframe,
    updateLayer,
    copyAnimation,
    pasteAnimationToLayer,
    setGraphEditorOpen,
  } = useEditorStore();
  const { settings, showToast } = useAppStore();
  const lang = settings.language;
  const layer = getSelectedLayer();

  const [exprInput, setExprInput] = useState('wiggle(2, 24)');
  const [exprError, setExprError] = useState<string | null>(null);

  if (!layer) {
    return <p className="text-xs text-[var(--sf-text-muted)] py-4 text-center">Select a layer first.</p>;
  }

  const kfs = layer.keyframes[selectedPropertyPath] ?? [];
  const activeExpr = layer.expressions.find((e) => e.propertyPath === selectedPropertyPath);

  const handleApplyExpression = () => {
    const err = validateExpressionSyntax(exprInput);
    setExprError(err);
    if (err) return;
    updateLayer(
      layer.id,
      (l) => {
        const existing = l.expressions.find((e) => e.propertyPath === selectedPropertyPath);
        if (existing) {
          existing.code = exprInput;
          existing.enabled = true;
          existing.lastError = null;
        } else {
          l.expressions.push({
            id: uid('expr'),
            propertyPath: selectedPropertyPath,
            code: exprInput,
            enabled: true,
            lastError: null,
          });
        }
      },
      true,
      { label: `Apply expression · ${formatPropertyLabel(selectedPropertyPath)}`, category: 'keyframe' }
    );
    showToast('Expression applied', 'success');
  };

  return (
    <div className="space-y-4">
      {/* Property & Graph Editor Launch */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <select
          value={selectedPropertyPath}
          onChange={(e) => setSelectedPropertyPath(e.target.value)}
          className="min-h-[42px] px-3 rounded-2xl bg-black/15 dark:bg-white/5 border border-[var(--sf-border)] text-xs font-medium"
        >
          {PROPS.map((p) => (
            <option key={p.path} value={p.path} className="bg-[#14141C] text-white">
              {p.label}
            </option>
          ))}
        </select>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              copyAnimation(layer.id);
              showToast(t(lang, 'animationCopied'), 'info');
            }}
            className="min-h-[40px] px-3 rounded-xl liquid-glass text-xs flex items-center gap-1 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>Copy</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (!pasteAnimationToLayer(layer.id)) {
                showToast(t(lang, 'noAnimationCopied'), 'info');
              } else {
                showToast(t(lang, 'animationPasted'), 'success');
              }
            }}
            className="min-h-[40px] px-3 rounded-xl liquid-glass text-xs cursor-pointer"
          >
            Paste
          </button>
          <button
            type="button"
            onClick={() => setGraphEditorOpen(true)}
            className="min-h-[40px] px-3 rounded-xl bg-[#7C5CFF] text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer"
          >
            <Activity className="w-3.5 h-3.5" />
            <span>{t(lang, 'graphEditor')}</span>
          </button>
        </div>
      </div>

      {/* Add Keyframe & Loop Mode */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            const val =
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
            addOrUpdateKeyframe(layer.id, selectedPropertyPath, currentTime, val, 'easeInOut');
          }}
          className="min-h-[40px] px-3.5 rounded-xl bg-[#3DE0FF]/20 text-[#3DE0FF] text-xs font-medium flex items-center gap-1.5 cursor-pointer"
        >
          <Diamond className="w-3.5 h-3.5 fill-[#3DE0FF]" />
          <span>Add Keyframe @ {currentTime.toFixed(2)}s</span>
        </button>

        <div className="flex items-center gap-1">
          {(['none', 'loop', 'pingPong', 'offset'] as LoopMode[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() =>
                updateLayer(
                  layer.id,
                  (l) => {
                    l.loopMode = m;
                  },
                  true,
                  { label: `Loop mode: ${m}`, category: 'keyframe' }
                )
              }
              className={`min-h-[36px] px-2.5 rounded-xl text-[11px] capitalize cursor-pointer ${
                layer.loopMode === m ? 'bg-[#7C5CFF] text-white' : 'bg-white/5 text-[var(--sf-text-muted)]'
              }`}
            >
              {m === 'pingPong' ? 'Ping-Pong' : m}
            </button>
          ))}
        </div>
      </div>

      {/* Keyframes List & Easing */}
      {kfs.length > 0 && (
        <div className="space-y-1.5 max-h-36 overflow-y-auto">
          {kfs.map((k) => (
            <div
              key={k.id}
              className="rounded-xl bg-black/15 dark:bg-white/5 px-3 py-1.5 flex items-center justify-between gap-2 text-xs"
            >
              <span className="font-mono-num">{k.time.toFixed(2)}s → {k.value.toFixed(2)}</span>
              <div className="flex items-center gap-1.5">
                <select
                  value={k.easing}
                  onChange={(e) =>
                    updateLayer(
                      layer.id,
                      (l) => {
                        const target = l.keyframes[selectedPropertyPath]?.find((x) => x.id === k.id);
                        if (target) target.easing = e.target.value as EasingType;
                      },
                      true,
                      {
                        label: `Change easing (${e.target.value}) · ${formatPropertyLabel(selectedPropertyPath)}`,
                        category: 'keyframe',
                      }
                    )
                  }
                  className="min-h-[34px] px-2 rounded-lg bg-black/25 border border-[var(--sf-border)] text-[11px]"
                >
                  {EASINGS.map((es) => (
                    <option key={es} value={es} className="bg-[#14141C] text-white">
                      {es}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => deleteKeyframe(layer.id, selectedPropertyPath, k.id)}
                  aria-label="Delete keyframe"
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Animators for Text & Shape */}
      {(layer.type === 'text' || layer.type === 'shape') && (
        <div className="space-y-2 pt-2 border-t border-[var(--sf-border)]">
          <span className="text-xs text-[var(--sf-text-muted)]">Add Animator Preset</span>
          <div className="flex flex-wrap gap-1.5">
            {ANIMATOR_TYPES.map((at) => (
              <button
                key={at}
                type="button"
                onClick={() =>
                  updateLayer(
                    layer.id,
                    (l) => {
                      l.animators.push({
                        id: uid('anim'),
                        type: at,
                        enabled: true,
                        offset: 0,
                        stagger: 0.1,
                        rangeStart: 0,
                        rangeEnd: 100,
                        intensity: 1,
                      });
                    },
                    true,
                    { label: `Add animator: ${at}`, category: 'keyframe' }
                  )
                }
                className="min-h-[36px] px-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs capitalize flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3 h-3 text-[#3DE0FF]" />
                <span>{at}</span>
              </button>
            ))}
          </div>
          {layer.animators.map((an) => (
            <div key={an.id} className="flex items-center justify-between rounded-xl bg-black/15 px-3 py-1.5 text-xs">
              <span className="capitalize font-medium">{an.type}</span>
              <button
                type="button"
                onClick={() =>
                  updateLayer(
                    layer.id,
                    (l) => {
                      l.animators = l.animators.filter((x) => x.id !== an.id);
                    },
                    true,
                    { label: `Remove animator: ${an.type}`, category: 'keyframe' }
                  )
                }
                className="text-rose-400 px-2 py-1 cursor-pointer"
              >
                Remove
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Sandboxed JS Expressions */}
      <div className="space-y-2 pt-2 border-t border-[var(--sf-border)]">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[#3DE0FF]" />
            <span>Expression ({selectedPropertyPath})</span>
          </span>
          {activeExpr && (
            <button
              type="button"
              onClick={() =>
                updateLayer(
                  layer.id,
                  (l) => {
                    l.expressions = l.expressions.filter((e) => e.propertyPath !== selectedPropertyPath);
                  },
                  true,
                  { label: `Clear expression · ${formatPropertyLabel(selectedPropertyPath)}`, category: 'keyframe' }
                )
              }
              className="text-xs text-rose-400 cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            value={exprInput}
            onChange={(e) => {
              setExprInput(e.target.value);
              setExprError(validateExpressionSyntax(e.target.value));
            }}
            placeholder="wiggle(2, 25) or loopOut('pingpong')"
            className="flex-1 min-h-[40px] px-3 rounded-xl bg-black/20 border border-[var(--sf-border)] font-mono-num text-xs"
          />
          <button
            type="button"
            onClick={handleApplyExpression}
            className="min-h-[40px] px-3.5 rounded-xl bg-[#7C5CFF] text-white text-xs font-medium cursor-pointer"
          >
            Apply
          </button>
        </div>
        {exprError && <p className="text-[11px] text-rose-400 font-mono-num">{exprError}</p>}
      </div>
    </div>
  );
};
