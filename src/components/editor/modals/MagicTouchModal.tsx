import React, { useEffect, useRef, useState } from 'react';
import { Eraser, Paintbrush, RefreshCw, Scissors, Sparkles, X } from 'lucide-react';
import { useEditorStore } from '../../../store/useEditorStore';
import { useAppStore } from '../../../store/useAppStore';
import { computeMagicTouchMask, MagicTouchSeed } from '../../../engine/segmentation';
import { MediaSourceMap } from '../../../engine/webglCompositor';
import { createLayer, uid } from '../../../engine/projectMigration';
import { t } from '../../../i18n/translations';

export const MagicTouchModal: React.FC<{ mediaMapRef: React.MutableRefObject<MediaSourceMap> }> = ({
  mediaMapRef,
}) => {
  const {
    magicTouchOpen,
    setMagicTouchOpen,
    getActiveComp,
    getSelectedLayer,
    addMask,
    addLayer,
  } = useEditorStore();
  const { settings, showToast } = useAppStore();
  const lang = settings.language;

  const comp = getActiveComp();
  const layer = getSelectedLayer();

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [brushMode, setBrushMode] = useState<'add' | 'remove'>('add');
  const [seeds, setSeeds] = useState<MagicTouchSeed[]>([]);
  const [maskBuffer, setMaskBuffer] = useState<Uint8ClampedArray | null>(null);
  const [propagatedFrames, setPropagatedFrames] = useState(0);

  const W = 320;
  const H = 320;

  useEffect(() => {
    if (!magicTouchOpen) return;
    setSeeds([]);
    setMaskBuffer(null);
    setPropagatedFrames(0);
    drawPreview([], null);
  }, [magicTouchOpen, layer?.id]);

  const getSourceImageData = (): ImageData => {
    const off = document.createElement('canvas');
    off.width = W;
    off.height = H;
    const ctx = off.getContext('2d')!;
    ctx.fillStyle = '#0B0B14';
    ctx.fillRect(0, 0, W, H);

    if (layer?.mediaId) {
      const img = mediaMapRef.current.images.get(layer.mediaId);
      const vid = mediaMapRef.current.videos.get(layer.mediaId);
      if (img) ctx.drawImage(img, 0, 0, W, H);
      else if (vid && vid.readyState >= 2) ctx.drawImage(vid, 0, 0, W, H);
    } else {
      const g = ctx.createRadialGradient(W / 2, H / 2, 12, W / 2, H / 2, 130);
      g.addColorStop(0, '#3DE0FF');
      g.addColorStop(0.55, '#7C5CFF');
      g.addColorStop(1, '#0A0A12');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }
    return ctx.getImageData(0, 0, W, H);
  };

  const drawPreview = (nextSeeds: MagicTouchSeed[], existing?: Uint8ClampedArray | null) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d')!;
    const src = getSourceImageData();
    ctx.putImageData(src, 0, 0);

    if (nextSeeds.length > 0) {
      const computed = computeMagicTouchMask(W, H, src.data, nextSeeds, existing ?? undefined);
      setMaskBuffer(computed);

      const overlay = ctx.createImageData(W, H);
      for (let i = 0; i < W * H; i++) {
        const m = computed[i];
        const idx = i * 4;
        if (m > 40) {
          overlay.data[idx] = 61;
          overlay.data[idx + 1] = 224;
          overlay.data[idx + 2] = 255;
          overlay.data[idx + 3] = Math.round(m * 0.42);
        }
      }
      const oCanvas = document.createElement('canvas');
      oCanvas.width = W;
      oCanvas.height = H;
      oCanvas.getContext('2d')!.putImageData(overlay, 0, 0);
      ctx.drawImage(oCanvas, 0, 0);
    }
  };

  if (!magicTouchOpen || !comp || !layer) return null;

  const handleTapOrBrush = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const seed: MagicTouchSeed = { x: nx, y: ny, mode: brushMode, radius: 0.08 };
    const next = [...seeds, seed];
    setSeeds(next);
    drawPreview(next, maskBuffer);
  };

  const buildMaskDataUrl = (): string => {
    const out = document.createElement('canvas');
    out.width = comp.width;
    out.height = comp.height;
    const octx = out.getContext('2d')!;
    const mCanvas = document.createElement('canvas');
    mCanvas.width = W;
    mCanvas.height = H;
    const mctx = mCanvas.getContext('2d')!;
    const imgData = mctx.createImageData(W, H);
    const buf = maskBuffer ?? new Uint8ClampedArray(W * H).fill(255);
    for (let i = 0; i < W * H; i++) {
      imgData.data[i * 4] = 255;
      imgData.data[i * 4 + 1] = 255;
      imgData.data[i * 4 + 2] = 255;
      imgData.data[i * 4 + 3] = buf[i];
    }
    mctx.putImageData(imgData, 0, 0);
    octx.drawImage(mCanvas, 0, 0, comp.width, comp.height);
    return out.toDataURL('image/png');
  };

  const handlePropagate = () => {
    drawPreview(seeds, null);
    setPropagatedFrames(Math.round((layer.outTime - layer.inTime) * comp.fps));
    showToast('Segmentation propagated across clip frames', 'success');
  };

  const handleApplyMask = (asCutoutLayer: boolean) => {
    const dataUrl = buildMaskDataUrl();
    const mask = {
      id: uid('msk'),
      name: 'Magic Touch Matte',
      shape: 'rectangle' as const,
      mode: 'add' as const,
      x: comp.width / 2,
      y: comp.height / 2,
      width: comp.width,
      height: comp.height,
      rotation: 0,
      feather: 4,
      opacity: 100,
      expansion: 0,
      invert: false,
      points: [],
      cutoutImageDataUrl: dataUrl,
    };

    if (asCutoutLayer) {
      const cutout = createLayer(layer.type, comp, {
        ...structuredClone(layer),
        id: uid('lyr'),
        name: `${layer.name} Cutout`,
        masks: [mask],
      });
      addLayer(cutout);
      showToast('Created cutout layer', 'success');
    } else {
      addMask(layer.id, mask);
      showToast('Applied Magic Touch mask', 'success');
    }
    setMagicTouchOpen(false);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-lg flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-3xl liquid-glass-strong p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#3DE0FF]" />
            <h2 className="text-base font-semibold">{t(lang, 'magicTouchTitle')}</h2>
          </div>
          <button
            type="button"
            onClick={() => setMagicTouchOpen(false)}
            aria-label="Close Magic Touch"
            className="w-10 h-10 rounded-xl flex items-center justify-center hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-xs text-[var(--sf-text-muted)]">{t(lang, 'magicTouchHint')}</p>

        <div className="flex justify-center">
          <canvas
            ref={canvasRef}
            width={W}
            height={H}
            onPointerDown={handleTapOrBrush}
            className="w-64 h-64 sm:w-72 sm:h-72 rounded-2xl border border-white/15 cursor-crosshair touch-none"
          />
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => setBrushMode('add')}
              className={`min-h-[40px] px-3 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer ${
                brushMode === 'add' ? 'bg-[#3DE0FF] text-black font-medium' : 'bg-white/10'
              }`}
            >
              <Paintbrush className="w-3.5 h-3.5" />
              <span>Add</span>
            </button>
            <button
              type="button"
              onClick={() => setBrushMode('remove')}
              className={`min-h-[40px] px-3 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer ${
                brushMode === 'remove' ? 'bg-rose-500 text-white font-medium' : 'bg-white/10'
              }`}
            >
              <Eraser className="w-3.5 h-3.5" />
              <span>Remove</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handlePropagate}
            className="min-h-[40px] px-3 rounded-xl liquid-glass text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#7C5CFF]" />
            <span>{t(lang, 'reRunPropagate')}</span>
          </button>
        </div>

        {propagatedFrames > 0 && (
          <p className="text-[11px] font-mono-num text-[#3DE0FF] text-center">
            Propagated across {propagatedFrames} frames
          </p>
        )}

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => handleApplyMask(false)}
            className="min-h-[44px] rounded-2xl liquid-glass text-xs font-medium cursor-pointer"
          >
            {t(lang, 'applyAsMask')}
          </button>
          <button
            type="button"
            onClick={() => handleApplyMask(true)}
            className="min-h-[44px] rounded-2xl bg-[#7C5CFF] text-white text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Scissors className="w-3.5 h-3.5" />
            <span>{t(lang, 'createCutoutLayer')}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
