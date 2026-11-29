import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Code2,
  Film,
  Folder,
  Image as ImageIcon,
  Layers,
  Music,
  PenTool,
  Shapes,
  Sparkles,
  SunMedium,
  Type,
  Upload,
} from 'lucide-react';
import { useEditorStore } from '../../../store/useEditorStore';
import { useAppStore } from '../../../store/useAppStore';
import { createLayer } from '../../../engine/projectMigration';
import { LayerType } from '../../../types/editor';
import { ensureSampleMediaInstalled } from '../../../utils/sampleMedia';
import { listMediaRecords, saveMediaRecord, StoredMediaRecord } from '../../../services/indexedDb';
import { extractWaveformPeaks } from '../../../engine/audioBeatDetector';
import { t } from '../../../i18n/translations';

const LAYER_TILES: Array<{ type: LayerType; label: string; icon: React.ReactNode }> = [
  { type: 'text', label: 'Text', icon: <Type className="w-4 h-4 text-amber-400" /> },
  { type: 'shape', label: 'Shape', icon: <Shapes className="w-4 h-4 text-pink-400" /> },
  { type: 'vector', label: 'Vector Pen', icon: <PenTool className="w-4 h-4 text-rose-400" /> },
  { type: 'solid', label: 'Solid', icon: <Layers className="w-4 h-4 text-indigo-400" /> },
  { type: 'gradient', label: 'Gradient', icon: <Sparkles className="w-4 h-4 text-violet-400" /> },
  { type: 'adjustment', label: 'Adjustment', icon: <Layers className="w-4 h-4 text-purple-400" /> },
  { type: 'group', label: 'Group', icon: <Folder className="w-4 h-4 text-slate-300" /> },
  { type: 'camera', label: '3D Camera', icon: <Camera className="w-4 h-4 text-sky-400" /> },
  { type: 'lens', label: 'Lens Flare', icon: <SunMedium className="w-4 h-4 text-yellow-400" /> },
  { type: 'expression', label: 'Expression', icon: <Code2 className="w-4 h-4 text-cyan-400" /> },
];

export const AddLayerSheet: React.FC = () => {
  const { getActiveComp, addLayer, setActiveDock } = useEditorStore();
  const { settings, showToast, setPermissionPrompt, setMediaLibrary } = useAppStore();
  const lang = settings.language;
  const comp = getActiveComp();

  const [mediaItems, setMediaItems] = useState<StoredMediaRecord[]>([]);
  const [proxyProgress, setProxyProgress] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    listMediaRecords().then(setMediaItems).catch(() => {});
  }, []);

  if (!comp) return null;

  const handleAddBuiltIn = (type: LayerType) => {
    const l = createLayer(type, comp);
    addLayer(l);
    setActiveDock(null);
    showToast(`Added ${l.name}`, 'success');
  };

  const processFiles = async (files: FileList | File[]) => {
    for (const file of Array.from(files)) {
      const mime = file.type;
      const isImg = mime.startsWith('image/');
      const isVid = mime.startsWith('video/');
      const isAud = mime.startsWith('audio/');
      if (!isImg && !isVid && !isAud) {
        showToast('Media format not supported', 'error');
        continue;
      }

      const id = `med_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      let thumbnailDataUrl: string | undefined;
      let width = comp.width;
      let height = comp.height;
      let duration = comp.duration;
      let peaks: number[] | undefined;

      if (isImg) {
        const url = URL.createObjectURL(file);
        await new Promise<void>((res) => {
          const img = new Image();
          img.onload = () => {
            width = img.naturalWidth;
            height = img.naturalHeight;
            const c = document.createElement('canvas');
            c.width = 160;
            c.height = Math.max(90, Math.round((160 * height) / Math.max(1, width)));
            c.getContext('2d')?.drawImage(img, 0, 0, c.width, c.height);
            thumbnailDataUrl = c.toDataURL('image/jpeg', 0.7);
            URL.revokeObjectURL(url);
            res();
          };
          img.onerror = () => {
            URL.revokeObjectURL(url);
            res();
          };
          img.src = url;
        });
      }

      if (isVid) {
        setProxyProgress(15);
        const url = URL.createObjectURL(file);
        await new Promise<void>((res) => {
          const v = document.createElement('video');
          v.muted = true;
          v.src = url;
          v.onloadeddata = () => {
            width = v.videoWidth || comp.width;
            height = v.videoHeight || comp.height;
            duration = Math.min(30, v.duration || comp.duration);
            v.currentTime = Math.min(0.5, duration * 0.25);
          };
          v.onseeked = () => {
            const c = document.createElement('canvas');
            c.width = 160;
            c.height = 90;
            c.getContext('2d')?.drawImage(v, 0, 0, 160, 90);
            thumbnailDataUrl = c.toDataURL('image/jpeg', 0.7);
            URL.revokeObjectURL(url);
            res();
          };
          v.onerror = () => {
            URL.revokeObjectURL(url);
            res();
          };
        });
        setProxyProgress(75);
        await new Promise((r) => setTimeout(r, 150));
        setProxyProgress(100);
        setTimeout(() => setProxyProgress(null), 500);
      }

      if (isAud) {
        try {
          const ctx = new AudioContext();
          const decoded = await ctx.decodeAudioData((await file.arrayBuffer()).slice(0));
          duration = decoded.duration;
          peaks = extractWaveformPeaks(decoded.getChannelData(0), 64);
          await ctx.close();
        } catch {
          // Keep default peaks if audio decoder unavailable
        }
      }

      const rec: StoredMediaRecord = {
        id,
        name: file.name,
        kind: isImg ? 'image' : isVid ? 'video' : 'audio',
        mimeType: mime,
        size: file.size,
        width,
        height,
        duration,
        thumbnailDataUrl,
        proxyReady: true,
        createdAt: Date.now(),
        blob: file,
      };
      await saveMediaRecord(rec);

      const layer = createLayer(rec.kind, comp, {
        name: file.name,
        mediaId: id,
        mediaName: file.name,
        outTime: Math.min(comp.duration, Math.max(1, duration)),
        ...(peaks ? { audio: { volume: 1, muted: false, fadeIn: 0.2, fadeOut: 0.3, offsetMs: 0, waveformPeaks: peaks } } : {}),
      });
      addLayer(layer);
    }

    const updated = await listMediaRecords();
    setMediaItems(updated);
    setMediaLibrary(updated);
    setActiveDock(null);
  };

  const triggerImport = () => {
    setPermissionPrompt({
      kind: 'media',
      onContinue: () => fileRef.current?.click(),
    });
  };

  const handleLoadSamples = async () => {
    const updated = await ensureSampleMediaInstalled();
    setMediaItems(updated);
    setMediaLibrary(updated);
    showToast('Built-in sample media loaded', 'success');
  };

  const addMediaToTimeline = (m: StoredMediaRecord) => {
    const layer = createLayer(m.kind, comp, {
      name: m.name,
      mediaId: m.id,
      mediaName: m.name,
      outTime: Math.min(comp.duration, Math.max(1.5, m.duration || comp.duration)),
    });
    addLayer(layer);
    setActiveDock(null);
    showToast(`Added ${m.name}`, 'success');
  };

  return (
    <div className="space-y-4">
      <input
        ref={fileRef}
        type="file"
        multiple
        accept="image/*,video/*,audio/*"
        onChange={(e) => e.target.files && processFiles(e.target.files)}
        className="hidden"
      />

      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          if (e.dataTransfer.files.length > 0) processFiles(e.dataTransfer.files);
        }}
        className="flex flex-wrap gap-2"
      >
        <button
          type="button"
          onClick={triggerImport}
          className="flex-1 min-w-[160px] min-h-[44px] px-4 rounded-2xl bg-[#7C5CFF] text-white text-xs font-medium flex items-center justify-center gap-2 cursor-pointer"
        >
          <Upload className="w-4 h-4" />
          <span>{t(lang, 'importMedia')}</span>
        </button>
        <button
          type="button"
          onClick={handleLoadSamples}
          className="min-h-[44px] px-4 rounded-2xl liquid-glass text-xs font-medium flex items-center gap-2 cursor-pointer"
        >
          <Sparkles className="w-4 h-4 text-[#3DE0FF]" />
          <span>{t(lang, 'loadSampleMedia')}</span>
        </button>
      </div>

      {proxyProgress !== null && (
        <div className="rounded-2xl bg-black/20 p-3 space-y-1.5">
          <div className="flex justify-between text-xs">
            <span>Optimizing video for preview</span>
            <span className="font-mono-num">{proxyProgress}%</span>
          </div>
          <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
            <div className="h-full bg-[#3DE0FF] transition-all" style={{ width: `${proxyProgress}%` }} />
          </div>
        </div>
      )}

      {/* 13 Layer Types Grid */}
      <div className="space-y-1.5">
        <span className="text-xs text-[var(--sf-text-muted)]">Studio Layers</span>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {LAYER_TILES.map((item) => (
            <button
              key={item.type}
              type="button"
              onClick={() => handleAddBuiltIn(item.type)}
              className="min-h-[46px] px-3 rounded-2xl bg-black/15 dark:bg-white/5 hover:bg-white/10 border border-[var(--sf-border)] flex items-center gap-2 text-xs font-medium cursor-pointer"
            >
              {item.icon}
              <span className="truncate">{item.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Media Library Items */}
      {mediaItems.length > 0 && (
        <div className="space-y-2">
          <span className="text-xs text-[var(--sf-text-muted)]">{t(lang, 'mediaLibrary')}</span>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {mediaItems.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => addMediaToTimeline(m)}
                className="rounded-2xl bg-black/15 dark:bg-white/5 border border-[var(--sf-border)] overflow-hidden text-left hover:border-[#3DE0FF]/60 transition-colors cursor-pointer"
              >
                <div className="aspect-video bg-black/40 flex items-center justify-center overflow-hidden">
                  {m.thumbnailDataUrl ? (
                    <img
                      src={m.thumbnailDataUrl}
                      alt={m.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : m.kind === 'audio' ? (
                    <Music className="w-5 h-5 text-emerald-400" />
                  ) : m.kind === 'video' ? (
                    <Film className="w-5 h-5 text-[#7C5CFF]" />
                  ) : (
                    <ImageIcon className="w-5 h-5 text-[#3DE0FF]" />
                  )}
                </div>
                <p className="p-2 text-[11px] font-medium truncate">{m.name}</p>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
