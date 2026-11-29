export type ExportPhase = 'prepare' | 'video' | 'audio' | 'mux' | 'complete';

export interface ExportProgress {
  percent: number;
  frame: number;
  totalFrames: number;
  elapsedSeconds: number;
  etaSeconds: number;
  fpsRate: number;
  stage: string;
  phase: ExportPhase;
  codecLabel: string;
  resolutionLabel: string;
}

export interface RenderPhaseStep {
  id: ExportPhase;
  stepNumber: string;
  label: string;
  status: 'done' | 'active' | 'pending';
}

const PHASE_ORDER: ExportPhase[] = ['prepare', 'video', 'audio', 'mux', 'complete'];

export function computeRenderPhaseSteps(
  currentPhase: ExportPhase,
  format: 'mp4' | 'webm' | 'gif' | 'pngSequence' | 'png' | 'jpg',
  includeAudioStep = true
): RenderPhaseStep[] {
  const rawSteps: Array<{ id: ExportPhase; label: string }> =
    format === 'mp4'
      ? [
          { id: 'prepare', label: 'Initialize Encoder' },
          { id: 'video', label: 'Render & Encode H.264' },
          ...(includeAudioStep ? [{ id: 'audio' as const, label: 'Mix & Encode AAC' }] : []),
          { id: 'mux', label: 'Mux MP4 Container' },
        ]
      : [
          { id: 'prepare', label: 'Prepare Canvas' },
          { id: 'video', label: 'Render Frames' },
          { id: 'mux', label: 'Package Output' },
        ];

  const activeIdx = PHASE_ORDER.indexOf(currentPhase);

  return rawSteps.map((step, idx) => {
    const stepOrderIdx = PHASE_ORDER.indexOf(step.id);
    const status: RenderPhaseStep['status'] =
      currentPhase === 'complete' || activeIdx > stepOrderIdx
        ? 'done'
        : activeIdx === stepOrderIdx
          ? 'active'
          : 'pending';

    return {
      id: step.id,
      stepNumber: `0${idx + 1}.`,
      label: step.label,
      status,
    };
  });
}

export function formatClockSeconds(totalSeconds: number): string {
  const clamped = Math.max(0, Math.round(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function createInitialExportProgress(opts: {
  format: 'mp4' | 'webm' | 'gif' | 'pngSequence' | 'png' | 'jpg';
  width: number;
  height: number;
  fps: number;
  totalFrames: number;
  audioCodec?: 'aac' | 'opus';
  hasAudio?: boolean;
}): ExportProgress {
  const codecMap: Record<typeof opts.format, string> = {
    mp4: opts.hasAudio ? `MP4 · H.264 + ${(opts.audioCodec ?? 'aac').toUpperCase()}` : 'MP4 · H.264',
    webm: opts.hasAudio ? `WebM · VP9 + ${(opts.audioCodec ?? 'opus').toUpperCase()}` : 'WebM · VP9',
    gif: 'GIF · 256-Color Palette',
    pngSequence: 'ZIP · Lossless PNG Sequence',
    png: 'PNG · Still Frame',
    jpg: 'JPG · Still Frame',
  };

  return {
    percent: 2,
    frame: 0,
    totalFrames: Math.max(1, opts.totalFrames),
    elapsedSeconds: 0,
    etaSeconds: 0,
    fpsRate: 0,
    stage: opts.format === 'mp4' ? 'Preparing MP4 encoder' : 'Preparing renderer',
    phase: 'prepare',
    codecLabel: codecMap[opts.format],
    resolutionLabel: `${opts.width}×${opts.height} · ${opts.fps} fps`,
  };
}
