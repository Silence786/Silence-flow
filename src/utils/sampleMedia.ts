import { listMediaRecords, saveMediaRecord, StoredMediaRecord } from '../services/indexedDb';
import { extractWaveformPeaks } from '../engine/audioBeatDetector';

export const SAMPLE_ALPINE_IMAGE = '/src/assets/images/sample_alpine_dusk_1795930533921.jpg';
export const SAMPLE_PORTRAIT_IMAGE = '/src/assets/images/sample_studio_portrait_1795930534906.jpg';
export const SILENCE_ICON_IMAGE = '/src/assets/images/silence_app_icon_1795930531803.jpg';

function encodeWav(samples: Float32Array, sampleRate: number): Blob {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, samples.length * 2, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

export async function generateSampleSynthAudioBlob(durationSeconds = 6): Promise<{
  blob: Blob;
  peaks: number[];
}> {
  const sampleRate = 22050;
  const total = Math.floor(sampleRate * durationSeconds);
  const samples = new Float32Array(total);
  const bpm = 120;
  const beatSamples = Math.floor((60 / bpm) * sampleRate);

  for (let i = 0; i < total; i++) {
    const t = i / sampleRate;
    const beatPos = i % beatSamples;
    const kickEnv = Math.exp(-beatPos / (sampleRate * 0.08));
    const kick = Math.sin(2 * Math.PI * (55 + 90 * kickEnv) * t) * kickEnv * 0.65;
    const pad =
      (Math.sin(2 * Math.PI * 220 * t) * 0.14 +
        Math.sin(2 * Math.PI * 277.18 * t) * 0.1 +
        Math.sin(2 * Math.PI * 329.63 * t) * 0.12) *
      (0.75 + 0.25 * Math.sin(t * 2));
    samples[i] = Math.max(-0.95, Math.min(0.95, kick + pad));
  }

  return {
    blob: encodeWav(samples, sampleRate),
    peaks: extractWaveformPeaks(samples, 72),
  };
}

export async function generateSampleAnimatedVideoBlob(durationMs = 2400): Promise<{
  blob: Blob;
  thumbnailDataUrl: string;
}> {
  const canvas = document.createElement('canvas');
  canvas.width = 480;
  canvas.height = 270;
  const ctx = canvas.getContext('2d')!;

  const drawFrame = (t: number) => {
    const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    grad.addColorStop(0, '#0B0A1A');
    grad.addColorStop(0.5, '#311E7A');
    grad.addColorStop(1, '#0F364B');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    for (let i = 0; i < 6; i++) {
      const cx = canvas.width * (0.2 + 0.6 * ((i * 0.19 + t * 0.28) % 1));
      const cy = canvas.height * (0.5 + 0.3 * Math.sin(t * 2.4 + i));
      ctx.beginPath();
      ctx.arc(cx, cy, 24 + i * 6, 0, Math.PI * 2);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(124,92,255,0.45)' : 'rgba(61,224,255,0.4)';
      ctx.fill();
    }
  };

  drawFrame(0.3);
  const thumbnailDataUrl = canvas.toDataURL('image/jpeg', 0.78);

  if (typeof MediaRecorder === 'undefined' || !canvas.captureStream) {
    // Fallback static blob if headless browser lacks MediaRecorder canvas capture
    const fallbackBlob = await new Promise<Blob>((resolve) =>
      canvas.toBlob((b) => resolve(b || new Blob()), 'image/png')
    );
    return { blob: fallbackBlob, thumbnailDataUrl };
  }

  const stream = canvas.captureStream(24);
  const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
    ? 'video/webm;codecs=vp8'
    : 'video/webm';
  const recorder = new MediaRecorder(stream, { mimeType: mime });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  return new Promise((resolve) => {
    const start = performance.now();
    let raf = 0;
    recorder.onstop = () => {
      cancelAnimationFrame(raf);
      resolve({
        blob: new Blob(chunks, { type: mime }),
        thumbnailDataUrl,
      });
    };
    recorder.start();
    const step = () => {
      const elapsed = performance.now() - start;
      drawFrame(elapsed / 1000);
      if (elapsed >= durationMs) {
        recorder.stop();
      } else {
        raf = requestAnimationFrame(step);
      }
    };
    step();
  });
}

export async function ensureSampleMediaInstalled(): Promise<StoredMediaRecord[]> {
  const existing = await listMediaRecords();
  if (existing.some((m) => m.id === 'sample_audio_1')) {
    return existing;
  }

  const samplesToAdd: StoredMediaRecord[] = [];

  try {
    const res1 = await fetch(SAMPLE_ALPINE_IMAGE);
    if (res1.ok) {
      const blob = await res1.blob();
      samplesToAdd.push({
        id: 'sample_img_alpine',
        name: 'Alpine Dusk.jpg',
        kind: 'image',
        mimeType: 'image/jpeg',
        size: blob.size,
        width: 1280,
        height: 720,
        thumbnailDataUrl: SAMPLE_ALPINE_IMAGE,
        createdAt: Date.now() - 3000,
        blob,
      });
    }
  } catch {
    // Ignore offline fetch failure
  }

  try {
    const res2 = await fetch(SAMPLE_PORTRAIT_IMAGE);
    if (res2.ok) {
      const blob = await res2.blob();
      samplesToAdd.push({
        id: 'sample_img_portrait',
        name: 'Studio Dancer.jpg',
        kind: 'image',
        mimeType: 'image/jpeg',
        size: blob.size,
        width: 900,
        height: 1200,
        thumbnailDataUrl: SAMPLE_PORTRAIT_IMAGE,
        createdAt: Date.now() - 2000,
        blob,
      });
    }
  } catch {
    // Ignore offline fetch failure
  }

  const audio = await generateSampleSynthAudioBlob(6);
  samplesToAdd.push({
    id: 'sample_audio_1',
    name: 'Nocturne Pulse 120BPM.wav',
    kind: 'audio',
    mimeType: 'audio/wav',
    size: audio.blob.size,
    duration: 6,
    createdAt: Date.now() - 1000,
    blob: audio.blob,
  });

  const video = await generateSampleAnimatedVideoBlob(1200);
  if (video.blob.size > 0 && video.blob.type.startsWith('video/')) {
    samplesToAdd.push({
      id: 'sample_video_1',
      name: 'Prism Orbs Loop.webm',
      kind: 'video',
      mimeType: video.blob.type,
      size: video.blob.size,
      duration: 2.4,
      width: 480,
      height: 270,
      thumbnailDataUrl: video.thumbnailDataUrl,
      proxyReady: true,
      createdAt: Date.now(),
      blob: video.blob,
    });
  }

  for (const item of samplesToAdd) {
    await saveMediaRecord(item);
  }
  return listMediaRecords();
}
