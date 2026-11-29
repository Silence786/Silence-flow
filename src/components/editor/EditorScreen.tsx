import React, { useEffect, useMemo, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  Blend,
  ChevronLeft,
  ChevronRight,
  Diamond,
  Download,
  History,
  Layers,
  MoreHorizontal,
  Music,
  Pause,
  Play,
  Plus,
  Redo2,
  Repeat,
  Scissors,
  SkipBack,
  SkipForward,
  Sparkles,
  Type,
  Undo2,
  X,
} from 'lucide-react';
import { DockTab, useEditorStore } from '../../store/useEditorStore';
import { useAppStore } from '../../store/useAppStore';
import { MediaSourceMap, WebGL2Compositor } from '../../engine/webglCompositor';
import { PreviewCanvas } from './PreviewCanvas';
import { TimelinePanel } from './TimelinePanel';
import { AddLayerSheet } from './sheets/AddLayerSheet';
import { LayerInspectorSheet } from './sheets/LayerInspectorSheet';
import { EffectsBrowserSheet } from './sheets/EffectsBrowserSheet';
import { KeyframeSheet } from './sheets/KeyframeSheet';
import { MaskMagicTouchSheet } from './sheets/MaskMagicTouchSheet';
import { TextFontSheet } from './sheets/TextFontSheet';
import { AudioSheet } from './sheets/AudioSheet';
import { BlendSheet } from './sheets/BlendSheet';
import { MoreToolsSheet } from './sheets/MoreToolsSheet';
import { GraphEditorModal } from './modals/GraphEditorModal';
import { MagicTouchModal } from './modals/MagicTouchModal';
import { FontManagerModal } from './modals/FontManagerModal';
import { ExportModal } from './modals/ExportModal';
import { HistoryManagerPopover } from './modals/HistoryManagerPopover';
import { getMediaRecord, listProjects, saveProjectToDb } from '../../services/indexedDb';
import { uploadProjectToCloud } from '../../services/firebase';
import { t } from '../../i18n/translations';

function formatTimecode(seconds: number): string {
  const s = Math.max(0, seconds);
  const mins = Math.floor(s / 60);
  const secs = Math.floor(s % 60);
  const cs = Math.floor((s - Math.floor(s)) * 100);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

export const EditorScreen: React.FC = () => {
  const {
    project,
    past,
    future,
    historyOpen,
    currentTime,
    isPlaying,
    loopPlayback,
    activeDock,
    dirty,
    getActiveComp,
    setCurrentTime,
    setPlaying,
    toggleLoopPlayback,
    setActiveDock,
    setHistoryOpen,
    undo,
    redo,
    closeProject,
    setExportOpen,
    markSaved,
  } = useEditorStore();

  const { settings, updateSettings, user, setProjects, setScreen, showToast } = useAppStore();
  const lang = settings.language;

  const compositor = useMemo(() => new WebGL2Compositor(), []);
  const mediaMapRef = useRef<MediaSourceMap>({
    images: new Map(),
    videos: new Map(),
    audioLevels: new Map(),
  });
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioPoolRef = useRef<Map<string, HTMLAudioElement>>(new Map());

  const comp = getActiveComp();

  const captureThumbnail = (): string | undefined => {
    try {
      const canvas = previewCanvasRef.current;
      if (!canvas || canvas.width === 0 || canvas.height === 0) return undefined;
      return canvas.toDataURL('image/jpeg', 0.62);
    } catch {
      return undefined;
    }
  };

  const persistCurrentProject = async (silent = true) => {
    const cur = useEditorStore.getState().project;
    if (!cur) return;
    const thumb = captureThumbnail();
    const updated = thumb ? { ...cur, thumbnailDataUrl: thumb } : cur;
    await saveProjectToDb(updated);
    markSaved();
    const list = await listProjects();
    setProjects(list);
    if (settings.autoCloudSync && user) {
      try {
        await uploadProjectToCloud(user.uid, updated);
      } catch {
        if (!silent) showToast('Cloud sync skipped (payload or network)', 'error');
      }
    }
  };

  const handleBack = async () => {
    setPlaying(false);
    await persistCurrentProject(true);
    closeProject();
    setScreen('home');
  };

  // Autosave loop
  useEffect(() => {
    if (!project) return;
    const intervalMs = Math.max(2, settings.autosaveSeconds) * 1000;
    const timer = window.setInterval(() => {
      if (useEditorStore.getState().dirty) {
        persistCurrentProject(true);
      }
    }, intervalMs);
    return () => clearInterval(timer);
  }, [project?.id, settings.autosaveSeconds, settings.autoCloudSync, user?.uid]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const tag = el?.tagName;
      const inputType = tag === 'INPUT' ? (el as HTMLInputElement).type : '';
      const isTextEditing =
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        Boolean(el?.isContentEditable) ||
        (tag === 'INPUT' &&
          !['range', 'button', 'checkbox', 'radio', 'submit'].includes(inputType));

      if (isTextEditing) return;

      if (e.code === 'Space') {
        e.preventDefault();
        setPlaying(!useEditorStore.getState().isPlaying);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          const entry = redo();
          if (entry) showToast(`Redid: ${entry.label}`, 'info');
        } else {
          const entry = undo();
          if (entry) showToast(`Undid: ${entry.label}`, 'info');
        }
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        const entry = redo();
        if (entry) showToast(`Redid: ${entry.label}`, 'info');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo, setPlaying, showToast]);

  // Audio playback synchronization
  useEffect(() => {
    if (!comp) return;
    let cancelled = false;

    const syncAudio = async () => {
      const audioLayers = comp.layers.filter(
        (l) => (l.type === 'audio' || l.type === 'video') && l.mediaId && l.visible
      );

      if (!isPlaying) {
        for (const el of audioPoolRef.current.values()) {
          el.pause();
        }
        return;
      }

      for (const l of audioLayers) {
        if (cancelled) return;
        const activeNow = currentTime >= l.inTime && currentTime <= l.outTime;
        const muted = Boolean(l.audio?.muted);
        let el = audioPoolRef.current.get(l.id);

        if (!el && l.mediaId) {
          const rec = await getMediaRecord(l.mediaId);
          if (!rec || cancelled) continue;
          const url = URL.createObjectURL(rec.blob);
          el = new Audio(url);
          el.preload = 'auto';
          audioPoolRef.current.set(l.id, el);
        }

        if (!el) continue;

        if (!activeNow || muted) {
          if (!el.paused) el.pause();
          continue;
        }

        const baseVol = Math.max(0, Math.min(1, l.audio?.volume ?? 1));
        const localT = currentTime - l.inTime;
        const remainT = l.outTime - currentTime;
        const fadeIn = l.audio?.fadeIn ?? 0;
        const fadeOut = l.audio?.fadeOut ?? 0;
        const fadeGain =
          (fadeIn > 0 && localT < fadeIn ? localT / fadeIn : 1) *
          (fadeOut > 0 && remainT < fadeOut ? remainT / fadeOut : 1);
        el.volume = Math.max(0, Math.min(1, baseVol * fadeGain));

        const targetOffset = Math.max(0, localT + l.startOffset);
        if (Math.abs(el.currentTime - targetOffset) > 0.28) {
          try {
            el.currentTime = targetOffset;
          } catch {
            // Ignore seek failure before metadata
          }
        }
        if (el.paused) {
          el.play().catch(() => {
            // Ignore autoplay restriction in headless contexts
          });
        }
      }
    };

    syncAudio();
    return () => {
      cancelled = true;
    };
  }, [isPlaying, comp, Math.floor(currentTime * 4)]);

  useEffect(() => {
    return () => {
      for (const el of audioPoolRef.current.values()) {
        el.pause();
        if (el.src.startsWith('blob:')) URL.revokeObjectURL(el.src);
      }
      audioPoolRef.current.clear();
    };
  }, []);

  if (!project || !comp) return null;

  const allKeyframeTimes = Array.from(
    new Set(
      comp.layers.flatMap((l) =>
        Object.values(l.keyframes).flatMap((list) => list.map((k) => k.time))
      )
    )
  ).sort((a, b) => a - b);

  const stepKeyframe = (dir: -1 | 1) => {
    if (allKeyframeTimes.length === 0) {
      setCurrentTime(currentTime + dir * (1 / comp.fps));
      return;
    }
    if (dir < 0) {
      const prev = [...allKeyframeTimes].reverse().find((tVal) => tVal < currentTime - 0.02);
      setCurrentTime(prev ?? 0);
    } else {
      const next = allKeyframeTimes.find((tVal) => tVal > currentTime + 0.02);
      setCurrentTime(next ?? comp.duration);
    }
  };

  const cycleQuality = () => {
    const order = ['full', 'half', 'quarter'] as const;
    const idx = order.indexOf(settings.previewQuality);
    const next = order[(idx + 1) % order.length];
    updateSettings({ previewQuality: next });
  };

  const dockItems: Array<{ id: DockTab; label: string; icon: React.ReactNode }> = [
    { id: 'add', label: t(lang, 'dockAdd'), icon: <Plus className="w-4 h-4" /> },
    { id: 'layer', label: t(lang, 'dockLayer'), icon: <Layers className="w-4 h-4" /> },
    { id: 'effects', label: t(lang, 'dockEffects'), icon: <Sparkles className="w-4 h-4" /> },
    { id: 'keyframes', label: t(lang, 'dockKeyframes'), icon: <Diamond className="w-4 h-4" /> },
    { id: 'masks', label: t(lang, 'dockMasks'), icon: <Scissors className="w-4 h-4" /> },
    { id: 'text', label: t(lang, 'dockText'), icon: <Type className="w-4 h-4" /> },
    { id: 'audio', label: t(lang, 'dockAudio'), icon: <Music className="w-4 h-4" /> },
    { id: 'blend', label: t(lang, 'dockBlend'), icon: <Blend className="w-4 h-4" /> },
    { id: 'more', label: t(lang, 'dockMore'), icon: <MoreHorizontal className="w-4 h-4" /> },
  ];

  const sheetTitleMap: Record<DockTab, string> = {
    add: t(lang, 'addLayerTitle'),
    layer: t(lang, 'layerInspector'),
    effects: t(lang, 'effectsTitle'),
    keyframes: t(lang, 'keyframesTitle'),
    masks: t(lang, 'masksTitle'),
    text: t(lang, 'textTitle'),
    audio: t(lang, 'audioTitle'),
    blend: t(lang, 'blendTitle'),
    more: t(lang, 'moreTitle'),
  };

  return (
    <div
      data-testid="editor-screen"
      className="h-[100dvh] w-full flex flex-col bg-[var(--sf-bg)] text-[var(--sf-text)] overflow-hidden select-none"
    >
      {/* Top Studio Bar */}
      <header className="h-13 px-2.5 sm:px-4 flex items-center justify-between gap-2 liquid-glass border-x-0 border-t-0 shrink-0 z-20">
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            data-testid="editor-back-btn"
            onClick={handleBack}
            aria-label={t(lang, 'back')}
            className="min-h-[44px] min-w-[44px] px-2.5 rounded-xl flex items-center justify-center gap-1 hover:bg-white/10 text-xs font-medium cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">{t(lang, 'back')}</span>
          </button>

          <div className="min-w-0">
            <h1 className="text-xs sm:text-sm font-semibold truncate">{project.name}</h1>
            <p className="text-[10px] font-mono-num text-[var(--sf-text-muted)] truncate">
              {comp.width}x{comp.height} · {comp.fps} fps
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            data-testid="undo-btn"
            onClick={() => {
              const entry = undo();
              if (entry) showToast(`Undid: ${entry.label}`, 'info');
            }}
            disabled={past.length === 0}
            aria-label={t(lang, 'undo')}
            title={past.length > 0 ? `Undo: ${past[past.length - 1].label}` : t(lang, 'undo')}
            className="min-h-[44px] min-w-[40px] rounded-xl flex items-center justify-center hover:bg-white/10 disabled:opacity-30 cursor-pointer"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            data-testid="redo-btn"
            onClick={() => {
              const entry = redo();
              if (entry) showToast(`Redid: ${entry.label}`, 'info');
            }}
            disabled={future.length === 0}
            aria-label={t(lang, 'redo')}
            title={future.length > 0 ? `Redo: ${future[0].label}` : t(lang, 'redo')}
            className="min-h-[44px] min-w-[40px] rounded-xl flex items-center justify-center hover:bg-white/10 disabled:opacity-30 cursor-pointer"
          >
            <Redo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            data-testid="history-btn"
            onClick={() => setHistoryOpen(!historyOpen)}
            aria-label="Edit history"
            aria-expanded={historyOpen}
            title="Global Edit History"
            className={`min-h-[44px] px-2.5 rounded-xl flex items-center justify-center gap-1 text-xs font-mono-num cursor-pointer transition-colors ${
              historyOpen ? 'bg-[#3DE0FF]/20 text-[#3DE0FF]' : 'hover:bg-white/10 text-[var(--sf-text-muted)] hover:text-[var(--sf-text)]'
            }`}
          >
            <History className="w-4 h-4" />
            {past.length > 0 && <span className="text-[10px]">{past.length}</span>}
          </button>
          <button
            type="button"
            data-testid="open-export-btn"
            onClick={() => {
              setPlaying(false);
              setExportOpen(true);
            }}
            className="min-h-[40px] px-3 rounded-xl bg-[#7C5CFF] hover:bg-[#6D4AF5] text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{t(lang, 'export')}</span>
          </button>
        </div>
      </header>

      {/* Main WebGL2 Preview Canvas */}
      <main className="flex-1 min-h-0 relative">
        <PreviewCanvas
          compositor={compositor}
          mediaMapRef={mediaMapRef}
          previewCanvasRef={previewCanvasRef}
        />
      </main>

      {/* Transport Controls */}
      <div className="px-2 sm:px-4 py-1 flex items-center justify-between gap-1 liquid-glass border-x-0 border-b-0 shrink-0">
        <div className="text-[10px] sm:text-[11px] font-mono-num text-[var(--sf-text)] shrink-0 whitespace-nowrap">
          <span>{formatTimecode(currentTime)}</span>
          <span className="text-[var(--sf-text-muted)] hidden xs:inline sm:inline"> / {formatTimecode(comp.duration)}</span>
        </div>

        <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setCurrentTime(0)}
            aria-label="Jump to start"
            className="min-h-[40px] min-w-[28px] sm:min-w-[34px] rounded-lg flex items-center justify-center hover:bg-white/10 cursor-pointer"
          >
            <SkipBack className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => stepKeyframe(-1)}
            aria-label="Previous keyframe"
            className="min-h-[40px] min-w-[28px] sm:min-w-[34px] rounded-lg flex items-center justify-center hover:bg-white/10 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            data-testid="transport-play-btn"
            onClick={() => setPlaying(!isPlaying)}
            aria-label={isPlaying ? t(lang, 'pause') : t(lang, 'play')}
            className="min-h-[40px] min-w-[40px] sm:min-w-[44px] rounded-xl bg-[#7C5CFF] text-white flex items-center justify-center hover:bg-[#6D4AF5] cursor-pointer"
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
          </button>
          <button
            type="button"
            onClick={() => stepKeyframe(1)}
            aria-label="Next keyframe"
            className="min-h-[40px] min-w-[28px] sm:min-w-[34px] rounded-lg flex items-center justify-center hover:bg-white/10 cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setCurrentTime(comp.duration)}
            aria-label="Jump to end"
            className="min-h-[40px] min-w-[28px] sm:min-w-[34px] rounded-lg flex items-center justify-center hover:bg-white/10 cursor-pointer"
          >
            <SkipForward className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={toggleLoopPlayback}
            aria-label={t(lang, 'loop')}
            className={`min-h-[38px] min-w-[32px] rounded-lg flex items-center justify-center cursor-pointer ${
              loopPlayback ? 'text-[#3DE0FF] bg-[#3DE0FF]/15' : 'text-[var(--sf-text-muted)] hover:bg-white/10'
            }`}
          >
            <Repeat className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            data-testid="quality-cycle-btn"
            onClick={cycleQuality}
            aria-label="Cycle preview quality"
            className="min-h-[38px] px-2 rounded-lg liquid-glass text-[10px] font-mono-num cursor-pointer shrink-0"
          >
            {settings.previewQuality === 'full'
              ? t(lang, 'qualityFull')
              : settings.previewQuality === 'half'
                ? t(lang, 'qualityHalf')
                : t(lang, 'qualityQuarter')}
          </button>
        </div>
      </div>

      {/* Multi-Track Timeline */}
      <TimelinePanel />

      {/* Active Contextual Bottom Sheet */}
      <AnimatePresence>
        {activeDock && (
          <motion.div
            key={activeDock}
            data-testid={`sheet-${activeDock}`}
            initial={{ y: 120, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 120, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 360, damping: 32 }}
            className="fixed left-2 right-2 sm:left-1/2 sm:-translate-x-1/2 sm:w-full sm:max-w-xl bottom-[68px] z-30 rounded-3xl liquid-glass-strong shadow-[0_-12px_40px_rgba(0,0,0,0.65)] overflow-hidden flex flex-col max-h-[48vh]"
          >
            <div className="px-4 py-2.5 border-b border-[var(--sf-border)] flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <span className="w-1.5 h-4 rounded-full bg-[#7C5CFF]" />
                <h2 className="text-xs sm:text-sm font-semibold">{sheetTitleMap[activeDock]}</h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveDock(null)}
                aria-label="Close panel"
                className="min-h-[36px] min-w-[36px] rounded-xl flex items-center justify-center hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3.5 overflow-y-auto">
              {activeDock === 'add' && <AddLayerSheet />}
              {activeDock === 'layer' && <LayerInspectorSheet />}
              {activeDock === 'effects' && <EffectsBrowserSheet compositor={compositor} />}
              {activeDock === 'keyframes' && <KeyframeSheet />}
              {activeDock === 'masks' && <MaskMagicTouchSheet />}
              {activeDock === 'text' && <TextFontSheet />}
              {activeDock === 'audio' && <AudioSheet />}
              {activeDock === 'blend' && <BlendSheet />}
              {activeDock === 'more' && <MoreToolsSheet />}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Bottom Liquid-Glass Dock */}
      <nav
        aria-label="Editor tools"
        className="px-2 py-1.5 pb-safe liquid-glass border-x-0 border-b-0 shrink-0 z-30"
      >
        <div className="flex items-center justify-start sm:justify-center gap-1 overflow-x-auto no-scrollbar">
          {dockItems.map((item) => {
            const active = activeDock === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`dock-${item.id}`}
                onClick={() => setActiveDock(item.id)}
                className={`min-h-[44px] min-w-[56px] px-2.5 rounded-2xl flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#7C5CFF] text-white shadow-[0_4px_16px_rgba(124,92,255,0.45)]'
                    : 'text-[var(--sf-text-muted)] hover:text-[var(--sf-text)] hover:bg-white/10'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Editor Modals */}
      <HistoryManagerPopover />
      <GraphEditorModal />
      <MagicTouchModal mediaMapRef={mediaMapRef} />
      <FontManagerModal />
      <ExportModal compositor={compositor} mediaMapRef={mediaMapRef} />
    </div>
  );
};
