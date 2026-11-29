import React, { useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Diamond,
  Eye,
  EyeOff,
  Folder,
  Lock,
  Scissors,
  Sparkles,
  Trash2,
  Unlock,
  ZoomIn,
  ZoomOut,
  ArrowUp,
  ArrowDown,
  Bookmark,
} from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { useAppStore } from '../../store/useAppStore';

export const TimelinePanel: React.FC = () => {
  const {
    project,
    selectedLayerId,
    selectLayer,
    currentTime,
    setCurrentTime,
    beginHistoryTransaction,
    commitHistoryTransaction,
    updateLayer,
    moveLayerOrder,
    splitLayerAtPlayhead,
    deleteLayer,
    addOrUpdateKeyframe,
    addMarker,
    setGraphEditorOpen,
    setActiveDock,
  } = useEditorStore();
  const { showToast } = useAppStore();

  const comp = project?.compositions.find((c) => c.id === project.activeCompositionId) ?? project?.compositions[0] ?? null;

  const [pxPerSec, setPxPerSec] = useState(72);
  const [timelineHeight, setTimelineHeight] = useState(210);
  const [expandedLayers, setExpandedLayers] = useState<Record<string, boolean>>({});
  const [orbitOpen, setOrbitOpen] = useState(false);

  const rulerRef = useRef<HTMLDivElement>(null);
  const longPressRef = useRef<number | null>(null);
  const dragLayerRef = useRef<{
    layerId: string;
    mode: 'move' | 'trimLeft' | 'trimRight';
    startX: number;
    origIn: number;
    origOut: number;
  } | null>(null);

  if (!comp) return null;

  const totalWidth = Math.max(320, comp.duration * pxPerSec);
  const orderedLayers = [...comp.layers].reverse(); // Topmost layer first

  const timeFromClientX = (clientX: number) => {
    const rect = rulerRef.current?.getBoundingClientRect();
    if (!rect) return currentTime;
    const x = Math.max(0, clientX - rect.left);
    return Math.max(0, Math.min(comp.duration, x / pxPerSec));
  };

  const handleResizePointerDown = (e: React.PointerEvent) => {
    const startY = e.clientY;
    const origH = timelineHeight;
    const onMove = (ev: PointerEvent) => {
      setTimelineHeight(Math.max(130, Math.min(380, origH + (startY - ev.clientY))));
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const startLayerDrag = (
    e: React.PointerEvent,
    layerId: string,
    mode: 'move' | 'trimLeft' | 'trimRight',
    origIn: number,
    origOut: number
  ) => {
    e.stopPropagation();
    selectLayer(layerId);
    beginHistoryTransaction(
      mode === 'move' ? 'Shift clip timing' : mode === 'trimLeft' ? 'Trim clip in-point' : 'Trim clip out-point',
      'timeline'
    );
    dragLayerRef.current = { layerId, mode, startX: e.clientX, origIn, origOut };

    const onMove = (ev: PointerEvent) => {
      const d = dragLayerRef.current;
      if (!d) return;
      const dt = (ev.clientX - d.startX) / pxPerSec;
      updateLayer(
        d.layerId,
        (l) => {
          const dur = d.origOut - d.origIn;
          if (d.mode === 'move') {
            const nextIn = Math.max(0, Math.min(comp.duration - dur, d.origIn + dt));
            l.inTime = Number(nextIn.toFixed(2));
            l.outTime = Number((nextIn + dur).toFixed(2));
          } else if (d.mode === 'trimLeft') {
            l.inTime = Number(Math.max(0, Math.min(d.origOut - 0.1, d.origIn + dt)).toFixed(2));
          } else {
            l.outTime = Number(Math.min(comp.duration, Math.max(d.origIn + 0.1, d.origOut + dt)).toFixed(2));
          }
        },
        false
      );
    };
    const onUp = () => {
      dragLayerRef.current = null;
      commitHistoryTransaction();
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <section
      data-testid="timeline-panel"
      className="relative flex flex-col liquid-glass border-x-0 border-b-0 select-none"
      style={{ height: `${timelineHeight}px` }}
    >
      {/* Drag Handle + Timeline Toolbar */}
      <div className="flex items-center justify-between px-3 py-1 border-b border-[var(--sf-border)] bg-black/20">
        <div
          onPointerDown={handleResizePointerDown}
          title="Drag to resize timeline"
          className="w-12 h-1.5 rounded-full bg-white/25 cursor-ns-resize"
        />

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setPxPerSec((p) => Math.max(32, p - 16))}
            aria-label="Zoom out timeline"
            className="min-w-[36px] min-h-[32px] rounded-lg flex items-center justify-center hover:bg-white/10 cursor-pointer"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setPxPerSec((p) => Math.min(200, p + 16))}
            aria-label="Zoom in timeline"
            className="min-w-[36px] min-h-[32px] rounded-lg flex items-center justify-center hover:bg-white/10 cursor-pointer"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              addMarker({ time: currentTime, label: `M${comp.markers.length + 1}`, color: '#3DE0FF' });
              showToast('Marker added at playhead', 'info');
            }}
            aria-label="Add marker"
            className="min-w-[36px] min-h-[32px] rounded-lg flex items-center justify-center hover:bg-white/10 cursor-pointer"
          >
            <Bookmark className="w-3.5 h-3.5 text-[#3DE0FF]" />
          </button>
          {selectedLayerId && (
            <button
              type="button"
              onClick={() => splitLayerAtPlayhead(selectedLayerId)}
              aria-label="Split layer at playhead"
              className="min-w-[36px] min-h-[32px] rounded-lg flex items-center justify-center hover:bg-white/10 cursor-pointer"
            >
              <Scissors className="w-3.5 h-3.5 text-[#7C5CFF]" />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Tracks */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Track Headers */}
        <div className="w-36 sm:w-48 shrink-0 border-r border-[var(--sf-border)] overflow-y-auto bg-black/25">
          <div className="h-7 px-2.5 flex items-center text-[10px] text-[var(--sf-text-muted)] border-b border-[var(--sf-border)]">
            Layers ({comp.layers.length})
          </div>
          {orderedLayers.map((layer) => {
            const isSel = layer.id === selectedLayerId;
            const expanded = Boolean(expandedLayers[layer.id]);
            const kfPaths = Object.entries(layer.keyframes).filter(([, list]) => list.length > 0);

            return (
              <div key={layer.id} className="border-b border-[var(--sf-border)]">
                <div
                  onClick={() => selectLayer(layer.id)}
                  className={`min-h-[40px] px-2 flex items-center justify-between gap-1 cursor-pointer ${
                    isSel ? 'bg-[#7C5CFF]/20' : 'hover:bg-white/5'
                  }`}
                >
                  <div className="flex items-center gap-1 min-w-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setExpandedLayers((s) => ({ ...s, [layer.id]: !s[layer.id] }));
                      }}
                      aria-label="Toggle keyframe rows"
                      className="w-6 h-6 flex items-center justify-center text-[var(--sf-text-muted)] cursor-pointer shrink-0"
                    >
                      {expanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                    </button>
                    {layer.type === 'group' && <Folder className="w-3.5 h-3.5 text-[#3DE0FF] shrink-0" />}
                    <span className="text-xs font-medium truncate">{layer.name}</span>
                  </div>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        updateLayer(
                          layer.id,
                          (l) => {
                            l.visible = !l.visible;
                          },
                          true,
                          { label: `${layer.visible ? 'Hide' : 'Show'} ${layer.name}`, category: 'layer' }
                        );
                      }}
                      aria-label="Toggle visibility"
                      className="w-6 h-6 flex items-center justify-center text-[var(--sf-text-muted)] hover:text-white cursor-pointer"
                    >
                      {layer.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3 opacity-40" />}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        updateLayer(
                          layer.id,
                          (l) => {
                            l.locked = !l.locked;
                          },
                          true,
                          { label: `${layer.locked ? 'Unlock' : 'Lock'} ${layer.name}`, category: 'layer' }
                        );
                      }}
                      aria-label="Toggle lock"
                      className="w-6 h-6 flex items-center justify-center text-[var(--sf-text-muted)] hover:text-white cursor-pointer"
                    >
                      {layer.locked ? <Lock className="w-3 h-3 text-amber-400" /> : <Unlock className="w-3 h-3 opacity-60" />}
                    </button>
                  </div>
                </div>

                {isSel && (
                  <div className="px-2 pb-1 flex items-center justify-end gap-1">
                    <button
                      type="button"
                      onClick={() => moveLayerOrder(layer.id, 'up')}
                      aria-label="Move layer up"
                      className="w-6 h-6 rounded flex items-center justify-center hover:bg-white/10 cursor-pointer"
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveLayerOrder(layer.id, 'down')}
                      aria-label="Move layer down"
                      className="w-6 h-6 rounded flex items-center justify-center hover:bg-white/10 cursor-pointer"
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteLayer(layer.id)}
                      aria-label="Delete layer"
                      className="w-6 h-6 rounded flex items-center justify-center text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                )}

                {expanded &&
                  kfPaths.map(([path]) => (
                    <div
                      key={path}
                      className="h-6 pl-7 pr-2 flex items-center text-[10px] font-mono-num text-[var(--sf-text-muted)] border-t border-white/5 truncate"
                    >
                      {path.replace('transform.', '')}
                    </div>
                  ))}
              </div>
            );
          })}
        </div>

        {/* Right Time Grid & Layer Bars */}
        <div className="flex-1 overflow-x-auto overflow-y-auto relative">
          <div style={{ width: `${totalWidth}px` }} className="relative min-h-full">
            {/* Time Ruler */}
            <div
              ref={rulerRef}
              onPointerDown={(e) => {
                setCurrentTime(timeFromClientX(e.clientX));
                longPressRef.current = window.setTimeout(() => setOrbitOpen(true), 550);
                const onMove = (ev: PointerEvent) => {
                  if (longPressRef.current) {
                    clearTimeout(longPressRef.current);
                    longPressRef.current = null;
                  }
                  setCurrentTime(timeFromClientX(ev.clientX));
                };
                const onUp = () => {
                  if (longPressRef.current) clearTimeout(longPressRef.current);
                  window.removeEventListener('pointermove', onMove);
                  window.removeEventListener('pointerup', onUp);
                };
                window.addEventListener('pointermove', onMove);
                window.addEventListener('pointerup', onUp);
              }}
              className="h-7 border-b border-[var(--sf-border)] relative cursor-ew-resize bg-black/20"
            >
              {Array.from({ length: Math.ceil(comp.duration) + 1 }).map((_, sec) => (
                <div
                  key={sec}
                  className="absolute top-0 bottom-0 border-l border-white/15 pl-1 text-[10px] font-mono-num text-[var(--sf-text-muted)]"
                  style={{ left: `${sec * pxPerSec}px` }}
                >
                  {sec}s
                </div>
              ))}

              {/* Markers */}
              {comp.markers.map((m) => (
                <div
                  key={m.id}
                  title={m.label}
                  onClick={(e) => {
                    e.stopPropagation();
                    setCurrentTime(m.time);
                  }}
                  style={{ left: `${m.time * pxPerSec}px`, backgroundColor: m.color }}
                  className="absolute bottom-0 w-2 h-2.5 -translate-x-1 rounded-t-sm cursor-pointer"
                />
              ))}
            </div>

            {/* Layer Timeline Bars */}
            {orderedLayers.map((layer) => {
              const isSel = layer.id === selectedLayerId;
              const expanded = Boolean(expandedLayers[layer.id]);
              const kfPaths = Object.entries(layer.keyframes).filter(([, list]) => list.length > 0);
              const leftPx = layer.inTime * pxPerSec;
              const widthPx = Math.max(18, (layer.outTime - layer.inTime) * pxPerSec);

              return (
                <div key={layer.id} className="border-b border-[var(--sf-border)]">
                  <div className="min-h-[40px] relative flex items-center">
                    <div
                      onPointerDown={(e) => startLayerDrag(e, layer.id, 'move', layer.inTime, layer.outTime)}
                      style={{
                        left: `${leftPx}px`,
                        width: `${widthPx}px`,
                        backgroundColor: `${layer.colorTag}33`,
                        borderColor: isSel ? '#3DE0FF' : `${layer.colorTag}99`,
                      }}
                      className="absolute h-7 rounded-lg border flex items-center overflow-hidden cursor-grab active:cursor-grabbing"
                    >
                      {/* Left Trim Handle */}
                      <div
                        onPointerDown={(e) =>
                          startLayerDrag(e, layer.id, 'trimLeft', layer.inTime, layer.outTime)
                        }
                        className="w-2.5 h-full bg-white/25 hover:bg-[#3DE0FF] cursor-ew-resize shrink-0"
                      />

                      {/* Audio waveform bars if audio/video */}
                      {layer.audio?.waveformPeaks && (
                        <div className="flex-1 h-full flex items-center gap-[1px] px-1 opacity-65 pointer-events-none">
                          {layer.audio.waveformPeaks.slice(0, 48).map((pk, idx) => (
                            <div
                              key={idx}
                              className="flex-1 bg-emerald-300 rounded-full"
                              style={{ height: `${Math.max(15, pk * 90)}%` }}
                            />
                          ))}
                        </div>
                      )}

                      {!layer.audio?.waveformPeaks && (
                        <span className="px-2 text-[10px] font-medium truncate flex-1 pointer-events-none">
                          {layer.name}
                        </span>
                      )}

                      {/* Right Trim Handle */}
                      <div
                        onPointerDown={(e) =>
                          startLayerDrag(e, layer.id, 'trimRight', layer.inTime, layer.outTime)
                        }
                        className="w-2.5 h-full bg-white/25 hover:bg-[#3DE0FF] cursor-ew-resize shrink-0"
                      />
                    </div>
                  </div>

                  {isSel && <div className="h-6" />}

                  {expanded &&
                    kfPaths.map(([path, kfs]) => (
                      <div key={path} className="h-6 relative border-t border-white/5">
                        {kfs.map((k) => (
                          <button
                            key={k.id}
                            type="button"
                            onClick={() => setCurrentTime(k.time)}
                            style={{ left: `${k.time * pxPerSec}px` }}
                            aria-label={`Keyframe at ${k.time}s`}
                            className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 text-[#3DE0FF] cursor-pointer"
                          >
                            <Diamond className="w-3 h-3 fill-[#3DE0FF]" />
                          </button>
                        ))}
                      </div>
                    ))}
                </div>
              );
            })}

            {/* Playhead Line */}
            <div
              style={{ left: `${currentTime * pxPerSec}px` }}
              onPointerDown={(e) => {
                e.stopPropagation();
                longPressRef.current = window.setTimeout(() => setOrbitOpen(true), 550);
              }}
              onPointerUp={() => {
                if (longPressRef.current) clearTimeout(longPressRef.current);
              }}
              className="absolute top-0 bottom-0 w-[2px] bg-[#3DE0FF] pointer-events-none z-10"
            >
              <div className="w-3 h-3 -translate-x-[5px] bg-[#3DE0FF] rotate-45 rounded-[2px]" />
            </div>
          </div>
        </div>
      </div>

      {/* Playhead Long-Press Radial Orbit Menu */}
      {orbitOpen && (
        <div
          onClick={() => setOrbitOpen(false)}
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="rounded-3xl liquid-glass-strong p-4 flex flex-wrap gap-2 max-w-xs justify-center"
          >
            <button
              type="button"
              onClick={() => {
                if (selectedLayerId) {
                  const l = comp.layers.find((x) => x.id === selectedLayerId);
                  if (l) addOrUpdateKeyframe(l.id, 'transform.x', currentTime, l.transform.x);
                  showToast('Keyframe added at playhead', 'success');
                }
                setOrbitOpen(false);
              }}
              className="min-h-[44px] px-3.5 rounded-2xl bg-[#7C5CFF] text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <Diamond className="w-3.5 h-3.5" />
              <span>Add Keyframe</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setOrbitOpen(false);
                setGraphEditorOpen(true);
              }}
              className="min-h-[44px] px-3.5 rounded-2xl liquid-glass text-xs font-medium cursor-pointer"
            >
              Graph Editor
            </button>
            <button
              type="button"
              onClick={() => {
                setOrbitOpen(false);
                setActiveDock('keyframes');
              }}
              className="min-h-[44px] px-3.5 rounded-2xl liquid-glass text-xs font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#3DE0FF]" />
              <span>Expressions</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
