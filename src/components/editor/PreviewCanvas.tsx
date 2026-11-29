import React, { useEffect, useRef, useState } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { useAppStore } from '../../store/useAppStore';
import { MediaSourceMap, resolveLayerTransform, WebGL2Compositor } from '../../engine/webglCompositor';
import { getMediaRecord } from '../../services/indexedDb';

interface Props {
  compositor: WebGL2Compositor;
  mediaMapRef: React.MutableRefObject<MediaSourceMap>;
  previewCanvasRef: React.MutableRefObject<HTMLCanvasElement | null>;
}

export const PreviewCanvas: React.FC<Props> = ({ compositor, mediaMapRef, previewCanvasRef }) => {
  const {
    project,
    selectedLayerId,
    selectLayer,
    currentTime,
    isPlaying,
    loopPlayback,
    setCurrentTime,
    setPlaying,
    activeTool,
    beginHistoryTransaction,
    commitHistoryTransaction,
    setAnimatedProperty,
    updateLayer,
  } = useEditorStore();
  const { settings, incrementDroppedFrames } = useAppStore();

  const comp = project?.compositions.find((c) => c.id === project.activeCompositionId) ?? project?.compositions[0] ?? null;

  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{
    mode: 'none' | 'move' | 'scale' | 'rotate' | 'pivot' | 'pan' | 'penPoint';
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origScaleX: number;
    origScaleY: number;
    origRot: number;
    origPivotX: number;
    origPivotY: number;
    origPanX: number;
    origPanY: number;
    pointIndex?: number;
  }>({
    mode: 'none',
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
    origScaleX: 1,
    origScaleY: 1,
    origRot: 0,
    origPivotX: 0,
    origPivotY: 0,
    origPanX: 0,
    origPanY: 0,
  });

  const pinchDistRef = useRef<number | null>(null);
  const activePointers = useRef<Map<number, { x: number; y: number }>>(new Map());

  // Hydrate image/video/mask media blobs from IndexedDB into mediaMapRef
  useEffect(() => {
    if (!comp) return;
    let cancelled = false;

    const loadMedia = async () => {
      for (const layer of comp.layers) {
        if (layer.mediaId) {
          if (layer.type === 'image' && !mediaMapRef.current.images.has(layer.mediaId)) {
            const rec = await getMediaRecord(layer.mediaId);
            if (rec && !cancelled) {
              const url = URL.createObjectURL(rec.blob);
              const img = new Image();
              img.onload = () => {
                if (!cancelled) {
                  mediaMapRef.current.images.set(layer.mediaId!, img);
                  renderNow();
                }
              };
              img.src = url;
            }
          }
          if (layer.type === 'video' && !mediaMapRef.current.videos.has(layer.mediaId)) {
            const rec = await getMediaRecord(layer.mediaId);
            if (rec && !cancelled) {
              const url = URL.createObjectURL(rec.proxyBlob || rec.blob);
              const vid = document.createElement('video');
              vid.muted = true;
              vid.playsInline = true;
              vid.preload = 'auto';
              vid.src = url;
              vid.onloadeddata = () => {
                if (!cancelled) renderNow();
              };
              mediaMapRef.current.videos.set(layer.mediaId, vid);
            }
          }
        }
        for (const mask of layer.masks) {
          if (mask.cutoutImageDataUrl && !mediaMapRef.current.images.has(`mask_${mask.id}`)) {
            const img = new Image();
            img.onload = () => {
              if (!cancelled) {
                mediaMapRef.current.images.set(`mask_${mask.id}`, img);
                renderNow();
              }
            };
            img.src = mask.cutoutImageDataUrl;
          }
        }
      }
    };

    loadMedia();
    return () => {
      cancelled = true;
    };
  }, [comp]);

  const qualityScale =
    settings.previewQuality === 'quarter' ? 0.25 : settings.previewQuality === 'half' ? 0.5 : 0.75;

  const renderNow = () => {
    const canvas = canvasRef.current;
    if (!canvas || !comp) return;
    previewCanvasRef.current = canvas;
    compositor.renderFrame(canvas, comp, currentTime, mediaMapRef.current, qualityScale);
  };

  // Sync video elements to currentTime when scrubbing/playing
  useEffect(() => {
    if (!comp) return;
    for (const layer of comp.layers) {
      if (layer.type === 'video' && layer.mediaId) {
        const vid = mediaMapRef.current.videos.get(layer.mediaId);
        if (vid && vid.readyState >= 1) {
          const targetT = Math.max(0, currentTime - layer.inTime + layer.startOffset);
          if (Math.abs(vid.currentTime - targetT) > 0.08) {
            try {
              vid.currentTime = targetT % Math.max(0.1, vid.duration || 5);
            } catch {
              // Ignore seek errors while loading
            }
          }
        }
      }
    }
    renderNow();
  }, [comp, currentTime, settings.previewQuality, project]);

  // Playback loop
  useEffect(() => {
    if (!isPlaying || !comp) return;
    let raf = 0;
    let last = performance.now();
    const frameBudgetMs = 1000 / comp.fps;

    const tick = (now: number) => {
      const dtMs = now - last;
      if (dtMs >= frameBudgetMs * 0.85) {
        if (dtMs > frameBudgetMs * 2.5) incrementDroppedFrames();
        last = now;
        const cur = useEditorStore.getState().currentTime;
        const next = cur + dtMs / 1000;
        if (next >= comp.duration) {
          if (loopPlayback) {
            setCurrentTime(0);
          } else {
            setCurrentTime(comp.duration);
            setPlaying(false);
            return;
          }
        } else {
          setCurrentTime(next);
        }
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, comp?.id, comp?.duration, comp?.fps, loopPlayback]);

  if (!comp) return null;

  const selectedLayer = comp.layers.find((l) => l.id === selectedLayerId) ?? null;
  const resolvedSelected =
    selectedLayer && selectedLayer.type !== 'audio'
      ? resolveLayerTransform(
          selectedLayer,
          comp.layers.findIndex((l) => l.id === selectedLayer.id),
          currentTime,
          comp
        ).transform
      : null;

  const toCompCoords = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: comp.width / 2, y: comp.height / 2 };
    const rect = canvas.getBoundingClientRect();
    const nx = (clientX - rect.left) / Math.max(1, rect.width);
    const ny = (clientY - rect.top) / Math.max(1, rect.height);
    return { x: nx * comp.width, y: ny * comp.height };
  };

  const handleCanvasPointerDown = (e: React.PointerEvent) => {
    activePointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (activePointers.current.size === 2) {
      const pts = Array.from(activePointers.current.values());
      pinchDistRef.current = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      dragRef.current.mode = 'pan';
      dragRef.current.startX = (pts[0].x + pts[1].x) / 2;
      dragRef.current.startY = (pts[0].y + pts[1].y) / 2;
      dragRef.current.origPanX = pan.x;
      dragRef.current.origPanY = pan.y;
      return;
    }

    if (e.button === 1 || e.shiftKey) {
      dragRef.current.mode = 'pan';
      dragRef.current.startX = e.clientX;
      dragRef.current.startY = e.clientY;
      dragRef.current.origPanX = pan.x;
      dragRef.current.origPanY = pan.y;
      return;
    }

    const pt = toCompCoords(e.clientX, e.clientY);

    // Pen Tool point addition for vector/shape bezier layers
    if (
      activeTool === 'penAdd' &&
      selectedLayer &&
      (selectedLayer.type === 'vector' || selectedLayer.type === 'shape') &&
      selectedLayer.shape
    ) {
      const lx = pt.x - (resolvedSelected?.x ?? comp.width / 2);
      const ly = pt.y - (resolvedSelected?.y ?? comp.height / 2);
      updateLayer(selectedLayer.id, (l) => {
        if (!l.shape) return;
        l.shape.kind = 'bezier';
        l.shape.points.push({
          id: `pt_${Date.now().toString(36)}`,
          x: Math.round(lx),
          y: Math.round(ly),
          inX: -30,
          inY: 0,
          outX: 30,
          outY: 0,
          corner: false,
        });
      });
      return;
    }

    // Hit test layers top-down
    let hitLayerId: string | null = null;
    for (let i = comp.layers.length - 1; i >= 0; i--) {
      const l = comp.layers[i];
      if (!l.visible || l.locked || l.type === 'audio' || l.type === 'camera' || l.type === 'group') continue;
      if (currentTime < l.inTime || currentTime > l.outTime) continue;
      const tr = resolveLayerTransform(l, i, currentTime, comp).transform;
      const dx = Math.abs(pt.x - tr.x);
      const dy = Math.abs(pt.y - tr.y);
      const hitRadius = l.type === 'solid' || l.type === 'gradient' ? comp.width : 220 * tr.scaleX;
      if (dx <= hitRadius && dy <= hitRadius) {
        hitLayerId = l.id;
        break;
      }
    }

    if (hitLayerId) {
      selectLayer(hitLayerId);
      const layer = comp.layers.find((l) => l.id === hitLayerId)!;
      if (!layer.locked) {
        const idx = comp.layers.findIndex((l) => l.id === hitLayerId);
        const tr = resolveLayerTransform(layer, idx, currentTime, comp).transform;
        beginHistoryTransaction(`Move ${layer.name}`, 'layer');
        dragRef.current = {
          mode: 'move',
          startX: e.clientX,
          startY: e.clientY,
          origX: tr.x,
          origY: tr.y,
          origScaleX: tr.scaleX,
          origScaleY: tr.scaleY,
          origRot: tr.rotation,
          origPivotX: tr.pivotX,
          origPivotY: tr.pivotY,
          origPanX: pan.x,
          origPanY: pan.y,
        };
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (activePointers.current.has(e.pointerId)) {
      activePointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
    if (activePointers.current.size === 2 && pinchDistRef.current) {
      const pts = Array.from(activePointers.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const ratio = dist / pinchDistRef.current;
      setZoom((z) => Math.max(0.4, Math.min(3.5, z * ratio)));
      pinchDistRef.current = dist;
      const cx = (pts[0].x + pts[1].x) / 2;
      const cy = (pts[0].y + pts[1].y) / 2;
      setPan({
        x: dragRef.current.origPanX + (cx - dragRef.current.startX),
        y: dragRef.current.origPanY + (cy - dragRef.current.startY),
      });
      return;
    }

    const d = dragRef.current;
    if (d.mode === 'none') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scaleToComp = comp.width / Math.max(1, rect.width);

    if (d.mode === 'pan') {
      setPan({
        x: d.origPanX + (e.clientX - d.startX),
        y: d.origPanY + (e.clientY - d.startY),
      });
      return;
    }

    if (!selectedLayer) return;
    const dx = (e.clientX - d.startX) * scaleToComp;
    const dy = (e.clientY - d.startY) * scaleToComp;

    if (d.mode === 'move') {
      setAnimatedProperty(selectedLayer.id, 'transform.x', Math.round(d.origX + dx), false);
      setAnimatedProperty(selectedLayer.id, 'transform.y', Math.round(d.origY + dy), false);
    } else if (d.mode === 'scale') {
      const delta = (dx - dy) / 220;
      const nextScale = Math.max(0.1, Number((d.origScaleX + delta).toFixed(2)));
      setAnimatedProperty(selectedLayer.id, 'transform.scaleX', nextScale, false);
      if (!selectedLayer.transform.linkScale) {
        setAnimatedProperty(selectedLayer.id, 'transform.scaleY', nextScale, false);
      }
    } else if (d.mode === 'rotate') {
      const nextRot = Math.round((d.origRot + dx * 0.45) % 360);
      setAnimatedProperty(selectedLayer.id, 'transform.rotation', nextRot, false);
    } else if (d.mode === 'pivot') {
      updateLayer(
        selectedLayer.id,
        (l) => {
          l.transform.pivotX = Math.round(d.origPivotX + dx);
          l.transform.pivotY = Math.round(d.origPivotY + dy);
        },
        false
      );
    }
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    activePointers.current.delete(e.pointerId);
    if (activePointers.current.size < 2) pinchDistRef.current = null;
    if (dragRef.current.mode !== 'none' && dragRef.current.mode !== 'pan') {
      commitHistoryTransaction();
    }
    dragRef.current.mode = 'none';
  };

  return (
    <div
      ref={containerRef}
      data-testid="preview-viewport"
      onWheel={(e) => {
        if (e.ctrlKey || Math.abs(e.deltaY) > 0) {
          setZoom((z) => Math.max(0.4, Math.min(3.5, z - e.deltaY * 0.001)));
        }
      }}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className="relative w-full h-full flex items-center justify-center overflow-hidden bg-[#050508] select-none touch-none"
    >
      {/* Zoom controls HUD */}
      <div className="absolute top-2 right-2 z-20 flex items-center gap-1 rounded-xl liquid-glass px-2 py-1 text-[11px] font-mono-num">
        <button
          type="button"
          onClick={() => {
            setZoom(1);
            setPan({ x: 0, y: 0 });
          }}
          className="px-1.5 py-0.5 hover:text-[#3DE0FF] cursor-pointer"
        >
          {Math.round(zoom * 100)}%
        </button>
      </div>

      <div
        className="relative flex items-center justify-center shadow-[0_20px_60px_rgba(0,0,0,0.75)]"
        style={{
          transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
          aspectRatio: `${comp.width} / ${comp.height}`,
          maxHeight: '94%',
          maxWidth: '94%',
          height: comp.height >= comp.width ? '92%' : 'auto',
          width: comp.width > comp.height ? '92%' : 'auto',
        }}
      >
        <canvas
          ref={canvasRef}
          data-testid="compositor-canvas"
          onPointerDown={handleCanvasPointerDown}
          className="w-full h-full rounded-lg checkerboard-bg block cursor-crosshair"
        />

        {/* Grid & Safe Zone Overlays */}
        {settings.showGrid && (
          <div
            className="absolute inset-0 pointer-events-none rounded-lg"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(255,255,255,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.08) 1px, transparent 1px)',
              backgroundSize: '33.333% 33.333%',
            }}
          />
        )}
        {settings.showSafeZones && (
          <div className="absolute inset-[10%] border border-dashed border-[#3DE0FF]/40 pointer-events-none rounded" />
        )}

        {/* Interactive Transform Gizmo Overlay */}
        {selectedLayer && resolvedSelected && !selectedLayer.locked && selectedLayer.type !== 'audio' && (
          <div
            className="absolute pointer-events-none"
            style={{
              left: `${(resolvedSelected.x / comp.width) * 100}%`,
              top: `${(resolvedSelected.y / comp.height) * 100}%`,
              width: '130px',
              height: '130px',
              transform: `translate(-50%, -50%) rotate(${resolvedSelected.rotation}deg)`,
            }}
          >
            <div className="w-full h-full border border-[#3DE0FF]/85 rounded-lg relative">
              {/* Rotate Handle */}
              <button
                type="button"
                aria-label="Rotate layer"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  beginHistoryTransaction(`Rotate ${selectedLayer.name}`, 'layer');
                  dragRef.current = {
                    mode: 'rotate',
                    startX: e.clientX,
                    startY: e.clientY,
                    origX: resolvedSelected.x,
                    origY: resolvedSelected.y,
                    origScaleX: resolvedSelected.scaleX,
                    origScaleY: resolvedSelected.scaleY,
                    origRot: resolvedSelected.rotation,
                    origPivotX: resolvedSelected.pivotX,
                    origPivotY: resolvedSelected.pivotY,
                    origPanX: pan.x,
                    origPanY: pan.y,
                  };
                }}
                className="pointer-events-auto absolute -top-7 left-1/2 -translate-x-1/2 w-5 h-5 rounded-full bg-[#3DE0FF] border-2 border-[#07070A] shadow cursor-grab"
              />
              {/* Scale Handle */}
              <button
                type="button"
                aria-label="Scale layer"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  beginHistoryTransaction(`Scale ${selectedLayer.name}`, 'layer');
                  dragRef.current = {
                    mode: 'scale',
                    startX: e.clientX,
                    startY: e.clientY,
                    origX: resolvedSelected.x,
                    origY: resolvedSelected.y,
                    origScaleX: resolvedSelected.scaleX,
                    origScaleY: resolvedSelected.scaleY,
                    origRot: resolvedSelected.rotation,
                    origPivotX: resolvedSelected.pivotX,
                    origPivotY: resolvedSelected.pivotY,
                    origPanX: pan.x,
                    origPanY: pan.y,
                  };
                }}
                className="pointer-events-auto absolute -bottom-2.5 -right-2.5 w-5 h-5 rounded bg-[#7C5CFF] border-2 border-white shadow cursor-nwse-resize"
              />
              {/* Pivot Handle */}
              <button
                type="button"
                aria-label="Move pivot"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  beginHistoryTransaction(`Move pivot · ${selectedLayer.name}`, 'layer');
                  dragRef.current = {
                    mode: 'pivot',
                    startX: e.clientX,
                    startY: e.clientY,
                    origX: resolvedSelected.x,
                    origY: resolvedSelected.y,
                    origScaleX: resolvedSelected.scaleX,
                    origScaleY: resolvedSelected.scaleY,
                    origRot: resolvedSelected.rotation,
                    origPivotX: resolvedSelected.pivotX,
                    origPivotY: resolvedSelected.pivotY,
                    origPanX: pan.x,
                    origPanY: pan.y,
                  };
                }}
                className="pointer-events-auto absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-4 h-4 rounded-full border-2 border-[#3DE0FF] bg-black/50 cursor-move"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
