import { Muxer, ArrayBufferTarget } from 'mp4-muxer';
import { GIFEncoder, quantize, applyPalette } from 'gifenc';
import JSZip from 'jszip';
import { Composition } from '../types/editor';
import { MediaSourceMap, WebGL2Compositor } from './webglCompositor';
import { getMediaRecord } from '../services/indexedDb';
import {
  createInitialExportProgress,
  ExportPhase,
  ExportProgress,
} from './exportProgressUtils';

export type { ExportPhase, ExportProgress };

export type ExportFormat = 'mp4' | 'webm' | 'gif' | 'pngSequence' | 'png' | 'jpg';
export type ExportResolution = '480p' | '720p' | '1080p' | '2k' | '4k';

export interface ExportOptions {
  format: ExportFormat;
  resolution: ExportResolution;
  fps: 24 | 30 | 60;
  bitrateMbps: number;
  audioCodec: 'aac' | 'opus';
  startTime: number;
  endTime: number;
}

export function resolveExportDimensions(
  comp: Composition,
  resolution: ExportResolution
): { width: number; height: number } {
  const shortSideTarget: Record<ExportResolution, number> = {
    '480p': 480,
    '720p': 720,
    '1080p': 1080,
    '2k': 1440,
    '4k': 2160,
  };
  const targetShort = shortSideTarget[resolution];
  const compShort = Math.min(comp.width, comp.height);
  const scale = targetShort / Math.max(1, compShort);
  const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);
  return {
    width: even(comp.width * scale),
    height: even(comp.height * scale),
  };
}

async function mixAudioOffline(
  comp: Composition,
  startTime: number,
  endTime: number
): Promise<AudioBuffer | null> {
  const audioLayers = comp.layers.filter(
    (l) => (l.type === 'audio' || l.type === 'video') && l.visible && l.mediaId && !l.audio?.muted
  );
  if (audioLayers.length === 0 || typeof OfflineAudioContext === 'undefined') return null;

  const duration = Math.max(0.1, endTime - startTime);
  const sampleRate = 48000;
  const offline = new OfflineAudioContext(2, Math.ceil(duration * sampleRate), sampleRate);
  let attached = 0;

  for (const layer of audioLayers) {
    if (!layer.mediaId) continue;
    const rec = await getMediaRecord(layer.mediaId);
    if (!rec) continue;
    try {
      const ab = await rec.blob.arrayBuffer();
      const decoded = await offline.decodeAudioData(ab.slice(0));
      const src = offline.createBufferSource();
      src.buffer = decoded;
      const gain = offline.createGain();
      const vol = layer.audio?.volume ?? 1;
      gain.gain.setValueAtTime(vol, 0);

      const offsetSec = (layer.audio?.offsetMs ?? 0) / 1000;
      const layerStart = Math.max(0, layer.inTime - startTime);
      const layerEnd = Math.min(duration, layer.outTime - startTime);
      if (layerEnd > layerStart) {
        if (layer.audio?.fadeIn) {
          gain.gain.setValueAtTime(0.001, layerStart);
          gain.gain.linearRampToValueAtTime(vol, layerStart + layer.audio.fadeIn);
        }
        if (layer.audio?.fadeOut) {
          gain.gain.setValueAtTime(vol, Math.max(layerStart, layerEnd - layer.audio.fadeOut));
          gain.gain.linearRampToValueAtTime(0.001, layerEnd);
        }
        src.connect(gain);
        gain.connect(offline.destination);
        src.start(layerStart, Math.max(0, layer.startOffset + offsetSec), layerEnd - layerStart);
        attached++;
      }
    } catch {
      // Ignore tracks without decodable audio
    }
  }

  if (attached === 0) return null;
  return offline.startRendering();
}

export async function runOfflineExport(
  comp: Composition,
  media: MediaSourceMap,
  compositor: WebGL2Compositor,
  options: ExportOptions,
  onProgress: (p: ExportProgress) => void,
  signal: AbortSignal
): Promise<{ blob: Blob; fileName: string; mimeType: string }> {
  const { width, height } = resolveExportDimensions(comp, options.resolution);
  const scaleFactor = width / comp.width;
  const renderCanvas = document.createElement('canvas');
  renderCanvas.width = width;
  renderCanvas.height = height;

  const span = Math.max(1 / options.fps, options.endTime - options.startTime);
  const totalFrames = Math.max(1, Math.round(span * options.fps));
  const startedAt = performance.now();

  const hasAudioLayer = comp.layers.some(
    (l) => (l.type === 'audio' || l.type === 'video') && l.visible && Boolean(l.mediaId) && !l.audio?.muted
  );

  const baseProgress = createInitialExportProgress({
    format: options.format,
    width,
    height,
    fps: options.fps,
    totalFrames,
    audioCodec: options.audioCodec,
    hasAudio: hasAudioLayer,
  });

  const emitProgress = (
    patch: Partial<ExportProgress> & { percent: number; frame: number; stage: string; phase: ExportPhase }
  ) => {
    const elapsedSeconds = (performance.now() - startedAt) / 1000;
    const fpsRate = patch.frame > 0 ? patch.frame / Math.max(0.05, elapsedSeconds) : 0;
    onProgress({
      ...baseProgress,
      elapsedSeconds,
      fpsRate,
      ...patch,
    });
  };

  emitProgress({
    percent: 2,
    frame: 0,
    etaSeconds: 0,
    stage: options.format === 'mp4' ? 'Preparing MP4 encoder' : 'Preparing renderer',
    phase: 'prepare',
  });

  // Single-frame image export
  if (options.format === 'png' || options.format === 'jpg') {
    emitProgress({ percent: 45, frame: 1, etaSeconds: 0, stage: 'Rendering frame', phase: 'video' });
    compositor.renderFrame(renderCanvas, comp, options.startTime, media, scaleFactor);
    const mime = options.format === 'png' ? 'image/png' : 'image/jpeg';
    const blob = await new Promise<Blob>((resolve, reject) =>
      renderCanvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Image encode failed'))), mime, 0.94)
    );
    emitProgress({ percent: 100, frame: 1, etaSeconds: 0, stage: 'Complete', phase: 'complete' });
    return { blob, fileName: `silenceflow-frame.${options.format}`, mimeType: mime };
  }

  // PNG sequence ZIP export
  if (options.format === 'pngSequence') {
    const zip = new JSZip();
    for (let f = 0; f < totalFrames; f++) {
      if (signal.aborted) throw new Error('Export cancelled');
      const t = options.startTime + f / options.fps;
      compositor.renderFrame(renderCanvas, comp, t, media, scaleFactor);
      const blob = await new Promise<Blob>((res) => renderCanvas.toBlob((b) => res(b!), 'image/png'));
      zip.file(`frame_${String(f).padStart(5, '0')}.png`, blob);
      const elapsed = (performance.now() - startedAt) / 1000;
      const eta = (elapsed / (f + 1)) * (totalFrames - f - 1);
      emitProgress({
        percent: Math.round(((f + 1) / totalFrames) * 88),
        frame: f + 1,
        etaSeconds: Math.max(0, Math.round(eta)),
        stage: 'Packaging PNG sequence',
        phase: 'video',
      });
      if (f % 3 === 0) await new Promise((r) => setTimeout(r, 0));
    }
    emitProgress({ percent: 94, frame: totalFrames, etaSeconds: 1, stage: 'Compressing ZIP archive', phase: 'mux' });
    const zipBlob = await zip.generateAsync({ type: 'blob' });
    emitProgress({ percent: 100, frame: totalFrames, etaSeconds: 0, stage: 'Complete', phase: 'complete' });
    return { blob: zipBlob, fileName: 'silenceflow-png-sequence.zip', mimeType: 'application/zip' };
  }

  // Animated GIF export
  if (options.format === 'gif') {
    const gif = GIFEncoder();
    const ctx = renderCanvas.getContext('2d')!;
    const delayMs = Math.round(1000 / Math.min(24, options.fps));
    for (let f = 0; f < totalFrames; f++) {
      if (signal.aborted) throw new Error('Export cancelled');
      const t = options.startTime + f / options.fps;
      compositor.renderFrame(renderCanvas, comp, t, media, scaleFactor);
      const rgba = ctx.getImageData(0, 0, width, height).data;
      const palette = quantize(rgba, 256);
      const index = applyPalette(rgba, palette);
      gif.writeFrame(index, width, height, { palette, delay: delayMs });
      const elapsed = (performance.now() - startedAt) / 1000;
      const eta = (elapsed / (f + 1)) * (totalFrames - f - 1);
      emitProgress({
        percent: Math.round(((f + 1) / totalFrames) * 94),
        frame: f + 1,
        etaSeconds: Math.max(0, Math.round(eta)),
        stage: 'Encoding GIF frames',
        phase: 'video',
      });
      if (f % 2 === 0) await new Promise((r) => setTimeout(r, 0));
    }
    emitProgress({ percent: 97, frame: totalFrames, etaSeconds: 0, stage: 'Finalizing GIF palette', phase: 'mux' });
    gif.finish();
    const blob = new Blob([new Uint8Array(gif.bytes())], { type: 'image/gif' });
    emitProgress({ percent: 100, frame: totalFrames, etaSeconds: 0, stage: 'Complete', phase: 'complete' });
    return { blob, fileName: 'silenceflow-export.gif', mimeType: 'image/gif' };
  }

  // MP4 via WebCodecs + mp4-muxer (preferred offline non-choppy frame-by-frame)
  const canWebCodecs =
    options.format === 'mp4' &&
    typeof VideoEncoder !== 'undefined' &&
    typeof VideoFrame !== 'undefined';

  if (canWebCodecs) {
    try {
      const codec = 'avc1.42E01F';
      const support = await VideoEncoder.isConfigSupported({
        codec,
        width,
        height,
        bitrate: options.bitrateMbps * 1_000_000,
        framerate: options.fps,
      });

      if (support.supported) {
        const mixedAudio = await mixAudioOffline(comp, options.startTime, options.endTime);
        const hasAudioEncoder = mixedAudio && typeof AudioEncoder !== 'undefined';

        const muxer = new Muxer({
          target: new ArrayBufferTarget(),
          video: { codec: 'avc', width, height },
          audio: hasAudioEncoder
            ? { codec: 'aac', numberOfChannels: 2, sampleRate: mixedAudio.sampleRate }
            : undefined,
          fastStart: 'in-memory',
        });

        let encoderError: Error | null = null;
        let encodedChunks = 0;

        const videoEncoder = new VideoEncoder({
          output: (chunk, meta) => {
            try {
              muxer.addVideoChunk(chunk, meta);
              encodedChunks++;
            } catch (err) {
              encoderError = err instanceof Error ? err : new Error(String(err));
            }
          },
          error: (e) => {
            encoderError = e instanceof Error ? e : new Error(String(e));
          },
        });
        videoEncoder.configure({
          codec,
          width,
          height,
          bitrate: options.bitrateMbps * 1_000_000,
          framerate: options.fps,
        });

        for (let f = 0; f < totalFrames; f++) {
          if (signal.aborted) {
            try { videoEncoder.close(); } catch { /* ignore */ }
            throw new Error('Export cancelled');
          }
          if (encoderError) throw encoderError;

          const t = options.startTime + f / options.fps;
          compositor.renderFrame(renderCanvas, comp, t, media, scaleFactor);
          const timestampUs = Math.round((f / options.fps) * 1_000_000);
          const frame = new VideoFrame(renderCanvas, {
            timestamp: timestampUs,
            duration: Math.round(1_000_000 / options.fps),
          });
          videoEncoder.encode(frame, { keyFrame: f % options.fps === 0 });
          frame.close();

          const elapsed = (performance.now() - startedAt) / 1000;
          const eta = (elapsed / (f + 1)) * (totalFrames - f - 1);
          emitProgress({
            percent: 3 + Math.round(((f + 1) / totalFrames) * 82),
            frame: f + 1,
            etaSeconds: Math.max(0, Math.round(eta)),
            stage: 'Encoding H.264 frames',
            phase: 'video',
          });

          if (videoEncoder.encodeQueueSize > 6) {
            await new Promise((r) => setTimeout(r, 8));
          } else if (f % 4 === 0) {
            await new Promise((r) => setTimeout(r, 0));
          }
        }

        emitProgress({
          percent: 86,
          frame: totalFrames,
          etaSeconds: 1,
          stage: 'Flushing H.264 stream',
          phase: hasAudioEncoder && mixedAudio ? 'audio' : 'mux',
        });

        await Promise.race([
          videoEncoder.flush(),
          new Promise((_, reject) =>
            setTimeout(() => reject(new Error('WebCodecs flush timeout')), 4000)
          ),
        ]);
        if (encoderError) throw encoderError;
        if (encodedChunks === 0) throw new Error('WebCodecs produced zero video chunks');
        try { videoEncoder.close(); } catch { /* ignore */ }

        if (hasAudioEncoder && mixedAudio) {
          emitProgress({ percent: 89, frame: totalFrames, etaSeconds: 1, stage: 'Mixing AAC audio', phase: 'audio' });
          const audioEncoder = new AudioEncoder({
            output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
            error: () => {},
          });
          audioEncoder.configure({
            codec: 'mp4a.40.2',
            numberOfChannels: 2,
            sampleRate: mixedAudio.sampleRate,
            bitrate: 128000,
          });
          const ch0 = mixedAudio.getChannelData(0);
          const ch1 = mixedAudio.numberOfChannels > 1 ? mixedAudio.getChannelData(1) : ch0;
          const block = 1024;
          for (let i = 0; i < ch0.length; i += block) {
            const len = Math.min(block, ch0.length - i);
            const planar = new Float32Array(len * 2);
            planar.set(ch0.subarray(i, i + len), 0);
            planar.set(ch1.subarray(i, i + len), len);
            const ad = new AudioData({
              format: 'f32-planar',
              sampleRate: mixedAudio.sampleRate,
              numberOfFrames: len,
              numberOfChannels: 2,
              timestamp: Math.round((i / mixedAudio.sampleRate) * 1_000_000),
              data: planar,
            });
            audioEncoder.encode(ad);
            ad.close();
            if (i % (block * 24) === 0) {
              emitProgress({
                percent: 89 + Math.round((i / Math.max(1, ch0.length)) * 7),
                frame: totalFrames,
                etaSeconds: 1,
                stage: 'Mixing AAC audio',
                phase: 'audio',
              });
            }
          }
          await audioEncoder.flush();
          audioEncoder.close();
        }

        emitProgress({
          percent: 98,
          frame: totalFrames,
          etaSeconds: 0,
          stage: 'Finalizing MP4 container',
          phase: 'mux',
        });
        muxer.finalize();
        const blob = new Blob([muxer.target.buffer], { type: 'video/mp4' });
        emitProgress({ percent: 100, frame: totalFrames, etaSeconds: 0, stage: 'Complete', phase: 'complete' });
        return { blob, fileName: 'silenceflow-export.mp4', mimeType: 'video/mp4' };
      }
    } catch (err) {
      if (signal.aborted || (err instanceof Error && err.message === 'Export cancelled')) {
        throw err;
      }
      // Fall through cleanly to MediaRecorder fallback if WebCodecs H.264 is unsupported/stalled
    }
  }

  // Fallback: MediaRecorder (WebM / MP4 if supported by browser)
  if (typeof MediaRecorder === 'undefined' || !renderCanvas.captureStream) {
    throw new Error('This device browser does not support WebCodecs or MediaRecorder video encoding.');
  }

  const stream = renderCanvas.captureStream(options.fps);
  const preferredMime =
    options.format === 'mp4' && MediaRecorder.isTypeSupported('video/mp4')
      ? 'video/mp4'
      : MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : 'video/webm';

  const recorder = new MediaRecorder(stream, {
    mimeType: preferredMime,
    videoBitsPerSecond: options.bitrateMbps * 1_000_000,
  });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  return new Promise((resolve, reject) => {
    recorder.onstop = () => {
      const ext = preferredMime.includes('mp4') ? 'mp4' : 'webm';
      emitProgress({ percent: 100, frame: totalFrames, etaSeconds: 0, stage: 'Complete', phase: 'complete' });
      resolve({
        blob: new Blob(chunks, { type: preferredMime }),
        fileName: `silenceflow-export.${ext}`,
        mimeType: preferredMime,
      });
    };
    recorder.onerror = () => reject(new Error('MediaRecorder encoding failed.'));
    recorder.start();

    let f = 0;
    const tick = () => {
      if (signal.aborted) {
        recorder.stop();
        reject(new Error('Export cancelled'));
        return;
      }
      if (f >= totalFrames) {
        emitProgress({
          percent: 97,
          frame: totalFrames,
          etaSeconds: 0,
          stage: `Finalizing ${preferredMime.includes('mp4') ? 'MP4' : 'WebM'} container`,
          phase: 'mux',
        });
        recorder.stop();
        return;
      }
      const t = options.startTime + f / options.fps;
      compositor.renderFrame(renderCanvas, comp, t, media, scaleFactor);
      const elapsed = (performance.now() - startedAt) / 1000;
      const eta = (elapsed / (f + 1)) * (totalFrames - f - 1);
      emitProgress({
        percent: 3 + Math.round(((f + 1) / totalFrames) * 90),
        frame: f + 1,
        etaSeconds: Math.max(0, Math.round(eta)),
        stage: `Recording ${preferredMime.includes('mp4') ? 'MP4' : 'WebM'} frames`,
        phase: 'video',
      });
      f++;
      setTimeout(tick, Math.round(1000 / options.fps));
    };
    tick();
  });
}
