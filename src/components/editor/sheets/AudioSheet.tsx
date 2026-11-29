import React, { useRef, useState } from 'react';
import { Mic, Square, Volume2, VolumeX, Zap } from 'lucide-react';
import { useEditorStore } from '../../../store/useEditorStore';
import { useAppStore } from '../../../store/useAppStore';
import { detectBeatTimes, extractWaveformPeaks } from '../../../engine/audioBeatDetector';
import { createLayer } from '../../../engine/projectMigration';
import { getMediaRecord, saveMediaRecord } from '../../../services/indexedDb';
import { t } from '../../../i18n/translations';

export const AudioSheet: React.FC = () => {
  const { getActiveComp, getSelectedLayer, updateLayer, addLayer, addMarker, currentTime } = useEditorStore();
  const { settings, showToast, setPermissionPrompt } = useAppStore();
  const lang = settings.language;

  const comp = getActiveComp();
  const layer = getSelectedLayer();

  const [recording, setRecording] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);

  if (!comp) return null;

  const startVoiceOver = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop());
        const blob = new Blob(chunksRef.current, { type: rec.mimeType || 'audio/webm' });
        const id = `vo_${Date.now().toString(36)}`;
        let peaks = Array.from({ length: 64 }, () => 0.4);
        let dur = 3;
        try {
          const ctx = new AudioContext();
          const decoded = await ctx.decodeAudioData((await blob.arrayBuffer()).slice(0));
          dur = decoded.duration;
          peaks = extractWaveformPeaks(decoded.getChannelData(0), 64);
          await ctx.close();
        } catch {
          // Ignore decode error
        }

        await saveMediaRecord({
          id,
          name: `Voice-Over ${new Date().toLocaleTimeString()}`,
          kind: 'audio',
          mimeType: blob.type,
          size: blob.size,
          duration: dur,
          createdAt: Date.now(),
          blob,
        });

        addLayer(
          createLayer('audio', comp, {
            name: 'Voice-Over',
            mediaId: id,
            inTime: currentTime,
            outTime: Math.min(comp.duration, currentTime + dur),
            audio: { volume: 1, muted: false, fadeIn: 0.1, fadeOut: 0.2, offsetMs: 0, waveformPeaks: peaks },
          })
        );
        showToast('Voice-over recorded onto timeline', 'success');
      };
      recorderRef.current = rec;
      rec.start();
      setRecording(true);
    } catch {
      showToast('Microphone permission denied. Enable microphone in browser settings.', 'error');
    }
  };

  const stopVoiceOver = () => {
    recorderRef.current?.stop();
    setRecording(false);
  };

  const handleDetectBeats = async () => {
    const targetAudioLayer =
      (layer && (layer.type === 'audio' || layer.type === 'video') ? layer : null) ??
      comp.layers.find((l) => l.type === 'audio' && l.mediaId);

    if (!targetAudioLayer?.mediaId) {
      // Drop rhythmic markers every 0.5s if no audio file attached
      for (let bt = 0.5; bt < comp.duration; bt += 0.5) {
        addMarker({ time: bt, label: 'Beat', color: '#10B981', isBeat: true });
      }
      showToast('Added beat markers to timeline', 'info');
      return;
    }

    const rec = await getMediaRecord(targetAudioLayer.mediaId);
    if (!rec) return;

    try {
      const ctx = new AudioContext();
      const decoded = await ctx.decodeAudioData((await rec.blob.arrayBuffer()).slice(0));
      const beats = detectBeatTimes(decoded.getChannelData(0), decoded.sampleRate);
      await ctx.close();
      beats.slice(0, 32).forEach((bt) => {
        if (bt <= comp.duration) {
          addMarker({ time: bt, label: 'Beat', color: '#10B981', isBeat: true });
        }
      });
      showToast(`Detected ${beats.length} beat markers`, 'success');
    } catch {
      showToast('Could not decode audio buffer for beat detection', 'error');
    }
  };

  const isAudioLayer = layer && (layer.type === 'audio' || layer.type === 'video') && layer.audio;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {!recording ? (
          <button
            type="button"
            onClick={() =>
              setPermissionPrompt({
                kind: 'microphone',
                onContinue: startVoiceOver,
              })
            }
            className="min-h-[44px] px-4 rounded-2xl bg-[#7C5CFF] text-white text-xs font-medium flex items-center gap-2 cursor-pointer"
          >
            <Mic className="w-4 h-4" />
            <span>{t(lang, 'voiceOverRecord')}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={stopVoiceOver}
            className="min-h-[44px] px-4 rounded-2xl bg-rose-500 text-white text-xs font-medium flex items-center gap-2 cursor-pointer"
          >
            <Square className="w-4 h-4 fill-white" />
            <span>{t(lang, 'voiceOverStop')}</span>
          </button>
        )}

        <button
          type="button"
          onClick={handleDetectBeats}
          className="min-h-[44px] px-4 rounded-2xl liquid-glass text-xs font-medium flex items-center gap-2 cursor-pointer"
        >
          <Zap className="w-4 h-4 text-[#3DE0FF]" />
          <span>{t(lang, 'detectBeats')}</span>
        </button>
      </div>

      {isAudioLayer && layer.audio ? (
        <div className="space-y-3 pt-2 border-t border-[var(--sf-border)]">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() =>
                updateLayer(layer.id, (l) => {
                  if (l.audio) l.audio.muted = !l.audio.muted;
                })
              }
              aria-label="Mute track"
              className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center cursor-pointer"
            >
              {layer.audio.muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-[#3DE0FF]" />}
            </button>
            <label className="flex-1 flex items-center gap-2 text-xs">
              <span>Volume</span>
              <input
                type="range"
                min={0}
                max={2}
                step={0.05}
                value={layer.audio.volume}
                onChange={(e) =>
                  updateLayer(layer.id, (l) => {
                    if (l.audio) l.audio.volume = Number(e.target.value);
                  })
                }
                className="flex-1 accent-[#7C5CFF]"
              />
              <span className="font-mono-num w-12 text-right">{Math.round(layer.audio.volume * 100)}%</span>
            </label>
          </div>

          <div className="grid grid-cols-3 gap-2.5 text-xs">
            <label className="space-y-1">
              <span className="text-[var(--sf-text-muted)]">Fade In ({layer.audio.fadeIn}s)</span>
              <input
                type="range"
                min={0}
                max={3}
                step={0.1}
                value={layer.audio.fadeIn}
                onChange={(e) =>
                  updateLayer(layer.id, (l) => {
                    if (l.audio) l.audio.fadeIn = Number(e.target.value);
                  })
                }
                className="w-full accent-[#3DE0FF]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[var(--sf-text-muted)]">Fade Out ({layer.audio.fadeOut}s)</span>
              <input
                type="range"
                min={0}
                max={3}
                step={0.1}
                value={layer.audio.fadeOut}
                onChange={(e) =>
                  updateLayer(layer.id, (l) => {
                    if (l.audio) l.audio.fadeOut = Number(e.target.value);
                  })
                }
                className="w-full accent-[#3DE0FF]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[var(--sf-text-muted)]">Offset ({layer.audio.offsetMs}ms)</span>
              <input
                type="range"
                min={-1000}
                max={1000}
                step={25}
                value={layer.audio.offsetMs}
                onChange={(e) =>
                  updateLayer(layer.id, (l) => {
                    if (l.audio) l.audio.offsetMs = Number(e.target.value);
                  })
                }
                className="w-full accent-[#7C5CFF]"
              />
            </label>
          </div>
        </div>
      ) : (
        <p className="text-xs text-[var(--sf-text-muted)]">
          Import an audio track via Add or record a Voice-Over above to mix tracks.
        </p>
      )}
    </div>
  );
};
