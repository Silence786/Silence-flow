import React, { useRef, useState } from 'react';
import { CheckCircle2, Download, ExternalLink, Share2, X } from 'lucide-react';
import { useEditorStore } from '../../../store/useEditorStore';
import { useAppStore } from '../../../store/useAppStore';
import {
  ExportFormat,
  ExportResolution,
  resolveExportDimensions,
  runOfflineExport,
} from '../../../engine/exportPipeline';
import { createInitialExportProgress, ExportProgress } from '../../../engine/exportProgressUtils';
import { ExportProgressIndicator } from './ExportProgressIndicator';
import { MediaSourceMap, WebGL2Compositor } from '../../../engine/webglCompositor';
import { t } from '../../../i18n/translations';

interface Props {
  compositor: WebGL2Compositor;
  mediaMapRef: React.MutableRefObject<MediaSourceMap>;
}

export const ExportModal: React.FC<Props> = ({ compositor, mediaMapRef }) => {
  const { exportOpen, setExportOpen, getActiveComp, currentTime } = useEditorStore();
  const { settings } = useAppStore();
  const lang = settings.language;
  const comp = getActiveComp();

  const [format, setFormat] = useState<ExportFormat>('mp4');
  const [resolution, setResolution] = useState<ExportResolution>('1080p');
  const [fps, setFps] = useState<24 | 30 | 60>(comp?.fps ?? 30);
  const [bitrateMbps, setBitrateMbps] = useState(12);
  const [audioCodec, setAudioCodec] = useState<'aac' | 'opus'>('aac');
  const [rangeMode, setRangeMode] = useState<'whole' | 'region'>('whole');
  const [regionStart, setRegionStart] = useState(0);
  const [regionEnd, setRegionEnd] = useState(comp?.duration ?? 6);

  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<ExportProgress | null>(null);
  const [result, setResult] = useState<{ blob: Blob; url: string; fileName: string; mimeType: string } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  if (!exportOpen || !comp) return null;

  const hasAudioTrack = comp
    ? comp.layers.some(
        (l) => (l.type === 'audio' || l.type === 'video') && l.visible && Boolean(l.mediaId) && !l.audio?.muted
      )
    : false;

  const startExport = async () => {
    setErrorMsg(null);
    setResult(null);
    setRunning(true);
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const startTime =
        format === 'png' || format === 'jpg'
          ? currentTime
          : rangeMode === 'whole'
            ? 0
            : Math.max(0, regionStart);
      const endTime =
        rangeMode === 'whole' ? comp.duration : Math.min(comp.duration, Math.max(startTime + 0.2, regionEnd));

      const dims = resolveExportDimensions(comp, resolution);
      const totalFrames =
        format === 'png' || format === 'jpg'
          ? 1
          : Math.max(1, Math.round(Math.max(1 / fps, endTime - startTime) * fps));

      setProgress(
        createInitialExportProgress({
          format,
          width: dims.width,
          height: dims.height,
          fps,
          totalFrames,
          audioCodec,
          hasAudio: hasAudioTrack,
        })
      );

      const out = await runOfflineExport(
        comp,
        mediaMapRef.current,
        compositor,
        {
          format,
          resolution,
          fps,
          bitrateMbps,
          audioCodec,
          startTime,
          endTime,
        },
        setProgress,
        controller.signal
      );
      const url = URL.createObjectURL(out.blob);
      setResult({ ...out, url });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unknown export error');
    } finally {
      setRunning(false);
    }
  };

  const handleSave = () => {
    if (!result) return;
    const a = document.createElement('a');
    a.href = result.url;
    a.download = result.fileName;
    a.click();
  };

  const handleShare = async () => {
    if (!result || !navigator.share) {
      handleSave();
      return;
    }
    try {
      const file = new File([result.blob], result.fileName, { type: result.mimeType });
      await navigator.share({ files: [file], title: 'SilenceFlow Export' });
    } catch {
      handleSave();
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl liquid-glass-strong p-6 space-y-5 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">{t(lang, 'export')}</h2>
          <button
            type="button"
            onClick={() => {
              abortRef.current?.abort();
              setExportOpen(false);
            }}
            aria-label="Close export"
            className="w-10 h-10 rounded-xl flex items-center justify-center hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {result ? (
          <div className="space-y-4 text-center py-2">
            <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto" />
            <div className="space-y-1">
              <h3 className="text-base font-semibold">{t(lang, 'exportComplete')}</h3>
              <p className="text-xs text-[var(--sf-text-muted)] font-mono-num">
                {result.fileName} · {(result.blob.size / 1024).toFixed(1)} KB
              </p>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={handleSave}
                className="min-h-[44px] rounded-2xl bg-[#7C5CFF] text-white text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>{t(lang, 'saveToDevice')}</span>
              </button>
              <button
                type="button"
                onClick={handleShare}
                className="min-h-[44px] rounded-2xl liquid-glass text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Share2 className="w-4 h-4" />
                <span>{t(lang, 'share')}</span>
              </button>
              <a
                href={result.url}
                target="_blank"
                rel="noreferrer"
                className="min-h-[44px] rounded-2xl liquid-glass text-xs font-medium flex items-center justify-center gap-1.5"
              >
                <ExternalLink className="w-4 h-4" />
                <span>{t(lang, 'openPreview')}</span>
              </a>
            </div>
            <button
              type="button"
              onClick={() => setResult(null)}
              className="text-xs text-[#3DE0FF] cursor-pointer"
            >
              Export another format
            </button>
          </div>
        ) : running && progress ? (
          <ExportProgressIndicator
            progress={progress}
            format={format}
            hasAudioTrack={hasAudioTrack}
            cancelLabel={t(lang, 'cancel')}
            onCancel={() => abortRef.current?.abort()}
          />
        ) : (
          <div className="space-y-4">
            {errorMsg && (
              <div className="rounded-2xl bg-rose-500/15 border border-rose-500/30 p-3 text-xs text-rose-300">
                <p className="font-semibold">{t(lang, 'exportFailed')}</p>
                <p className="mt-0.5">{errorMsg}</p>
              </div>
            )}

            <div className="space-y-1.5">
              <span className="text-xs text-[var(--sf-text-muted)]">Format</span>
              <div className="grid grid-cols-3 gap-1.5">
                {([
                  ['mp4', 'MP4 (H.264)'],
                  ['webm', 'WebM'],
                  ['gif', 'GIF'],
                  ['pngSequence', 'PNG Seq'],
                  ['png', 'Frame PNG'],
                  ['jpg', 'Frame JPG'],
                ] as const).map(([id, lbl]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setFormat(id)}
                    className={`min-h-[40px] rounded-xl text-xs font-medium cursor-pointer ${
                      format === id ? 'bg-[#7C5CFF] text-white' : 'bg-black/15 dark:bg-white/5'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-xs text-[var(--sf-text-muted)]">Resolution</span>
              <div className="grid grid-cols-5 gap-1.5">
                {(['480p', '720p', '1080p', '2k', '4k'] as ExportResolution[]).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setResolution(r)}
                    className={`min-h-[40px] rounded-xl text-xs font-mono-num cursor-pointer ${
                      resolution === r ? 'bg-[#3DE0FF] text-black font-semibold' : 'bg-black/15 dark:bg-white/5'
                    }`}
                  >
                    {r.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="space-y-1.5">
                <span className="text-[var(--sf-text-muted)]">FPS</span>
                <div className="grid grid-cols-3 gap-1">
                  {([24, 30, 60] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setFps(f)}
                      className={`min-h-[38px] rounded-xl font-mono-num cursor-pointer ${
                        fps === f ? 'bg-[#7C5CFF] text-white' : 'bg-white/5'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="text-[var(--sf-text-muted)]">Audio Codec</span>
                <div className="grid grid-cols-2 gap-1">
                  {(['aac', 'opus'] as const).map((ac) => (
                    <button
                      key={ac}
                      type="button"
                      onClick={() => setAudioCodec(ac)}
                      className={`min-h-[38px] rounded-xl uppercase font-mono-num cursor-pointer ${
                        audioCodec === ac ? 'bg-[#7C5CFF] text-white' : 'bg-white/5'
                      }`}
                    >
                      {ac}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <label className="block space-y-1 text-xs">
              <span className="text-[var(--sf-text-muted)]">Video Bitrate ({bitrateMbps} Mbps)</span>
              <input
                type="range"
                min={2}
                max={40}
                value={bitrateMbps}
                onChange={(e) => setBitrateMbps(Number(e.target.value))}
                className="w-full accent-[#7C5CFF]"
              />
            </label>

            <div className="space-y-2 text-xs">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setRangeMode('whole')}
                  className={`flex-1 min-h-[38px] rounded-xl cursor-pointer ${
                    rangeMode === 'whole' ? 'bg-[#3DE0FF]/25 text-[#3DE0FF]' : 'bg-white/5'
                  }`}
                >
                  Whole Timeline (0 – {comp.duration}s)
                </button>
                <button
                  type="button"
                  onClick={() => setRangeMode('region')}
                  className={`flex-1 min-h-[38px] rounded-xl cursor-pointer ${
                    rangeMode === 'region' ? 'bg-[#3DE0FF]/25 text-[#3DE0FF]' : 'bg-white/5'
                  }`}
                >
                  Selected Region
                </button>
              </div>
              {rangeMode === 'region' && (
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    min={0}
                    max={comp.duration}
                    step={0.1}
                    value={regionStart}
                    onChange={(e) => setRegionStart(Number(e.target.value))}
                    className="min-h-[38px] px-3 rounded-xl bg-black/20 font-mono-num"
                  />
                  <input
                    type="number"
                    min={0.1}
                    max={comp.duration}
                    step={0.1}
                    value={regionEnd}
                    onChange={(e) => setRegionEnd(Number(e.target.value))}
                    className="min-h-[38px] px-3 rounded-xl bg-black/20 font-mono-num"
                  />
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={startExport}
              className="w-full min-h-[48px] rounded-2xl bg-[#7C5CFF] hover:bg-[#6D4AF5] text-white text-sm font-semibold cursor-pointer"
            >
              Start Offline Render ({format.toUpperCase()})
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
