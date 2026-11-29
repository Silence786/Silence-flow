import React from 'react';
import { Check, Loader2, X } from 'lucide-react';
import { ExportFormat } from '../../../engine/exportPipeline';
import {
  computeRenderPhaseSteps,
  ExportProgress,
  formatClockSeconds,
} from '../../../engine/exportProgressUtils';

interface Props {
  progress: ExportProgress;
  format: ExportFormat;
  hasAudioTrack: boolean;
  cancelLabel: string;
  onCancel: () => void;
}

export const ExportProgressIndicator: React.FC<Props> = ({
  progress,
  format,
  hasAudioTrack,
  cancelLabel,
  onCancel,
}) => {
  const pct = Math.max(0, Math.min(100, Math.round(progress.percent)));
  const radius = 32;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - pct / 100);
  const steps = computeRenderPhaseSteps(progress.phase, format, hasAudioTrack);

  return (
    <div
      data-testid="export-progress-indicator"
      className="space-y-5 py-2"
      aria-live="polite"
    >
      {/* Ring + Phase Headline */}
      <div className="flex items-center gap-4">
        <div className="relative w-20 h-20 shrink-0 flex items-center justify-center">
          <svg
            className="w-20 h-20 -rotate-90"
            viewBox="0 0 80 80"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="sfExportRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#7C5CFF" />
                <stop offset="100%" stopColor="#3DE0FF" />
              </linearGradient>
            </defs>
            <circle
              cx="40"
              cy="40"
              r={radius}
              fill="none"
              stroke="currentColor"
              strokeWidth="6"
              className="text-black/10 dark:text-white/10"
            />
            <circle
              cx="40"
              cy="40"
              r={radius}
              fill="none"
              stroke="url(#sfExportRingGrad)"
              strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              className="transition-[stroke-dashoffset] duration-200 ease-out"
            />
          </svg>
          <span
            data-testid="export-progress-percent"
            className="absolute text-sm font-semibold font-mono-num tabular-nums"
          >
            {pct}%
          </span>
        </div>

        <div className="min-w-0 flex-1 space-y-1">
          <p
            data-testid="export-progress-stage"
            className="text-sm font-semibold truncate"
          >
            {progress.stage}
          </p>
          <p className="text-xs text-[var(--sf-text-muted)] font-mono-num truncate">
            {progress.codecLabel}
          </p>
          <p className="text-[11px] text-[var(--sf-text-muted)] font-mono-num truncate">
            {progress.resolutionLabel}
          </p>
        </div>
      </div>

      {/* Linear Progress Bar */}
      <div className="space-y-1.5">
        <div
          role="progressbar"
          aria-label="Video export progress"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          className="h-2 rounded-full bg-black/15 dark:bg-white/10 overflow-hidden"
        >
          <div
            className="h-full w-full origin-left bg-gradient-to-r from-[#7C5CFF] to-[#3DE0FF] transition-transform duration-200 ease-out"
            style={{ transform: `scaleX(${pct / 100})` }}
          />
        </div>
      </div>

      {/* Live Telemetry Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 py-2.5 border-y border-[var(--sf-border)]">
        <div className="space-y-0.5">
          <div className="text-[11px] text-[var(--sf-text-muted)]">Frames</div>
          <div
            data-testid="export-metric-frames"
            className="text-xs font-semibold font-mono-num tabular-nums"
          >
            {progress.frame} / {progress.totalFrames}
          </div>
        </div>
        <div className="space-y-0.5">
          <div className="text-[11px] text-[var(--sf-text-muted)]">Speed</div>
          <div className="text-xs font-semibold font-mono-num tabular-nums">
            {progress.fpsRate > 0 ? `${progress.fpsRate.toFixed(1)} fps` : '—'}
          </div>
        </div>
        <div className="space-y-0.5">
          <div className="text-[11px] text-[var(--sf-text-muted)]">Elapsed</div>
          <div className="text-xs font-semibold font-mono-num tabular-nums">
            {formatClockSeconds(progress.elapsedSeconds)}
          </div>
        </div>
        <div className="space-y-0.5">
          <div className="text-[11px] text-[var(--sf-text-muted)]">Remaining</div>
          <div className="text-xs font-semibold font-mono-num tabular-nums">
            {progress.frame > 0 ? formatClockSeconds(progress.etaSeconds) : '—'}
          </div>
        </div>
      </div>

      {/* Real-time Rendering Phase Stepper */}
      <ol
        aria-label="Export rendering phases"
        className="space-y-2"
      >
        {steps.map((step) => {
          const isDone = step.status === 'done';
          const isActive = step.status === 'active';
          return (
            <li
              key={step.id}
              data-phase-status={step.status}
              className="flex items-center justify-between gap-3 text-xs"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                    isDone
                      ? 'bg-emerald-500/20 text-emerald-400'
                      : isActive
                        ? 'bg-[#7C5CFF]/25 text-[#3DE0FF]'
                        : 'bg-black/10 dark:bg-white/5 text-[var(--sf-text-muted)]'
                  }`}
                >
                  {isDone ? (
                    <Check className="w-3 h-3" />
                  ) : isActive ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <span className="w-1.5 h-1.5 rounded-full bg-current opacity-50" />
                  )}
                </span>
                <span
                  className={`truncate ${
                    isActive
                      ? 'font-semibold text-[var(--sf-text)]'
                      : isDone
                        ? 'text-[var(--sf-text)]'
                        : 'text-[var(--sf-text-muted)]'
                  }`}
                >
                  {step.stepNumber} {step.label}
                </span>
              </div>
              <span className="text-[11px] font-mono-num text-[var(--sf-text-muted)] shrink-0">
                {isDone ? 'Done' : isActive ? 'In progress' : 'Pending'}
              </span>
            </li>
          );
        })}
      </ol>

      <button
        type="button"
        onClick={onCancel}
        className="w-full min-h-[44px] rounded-2xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
      >
        <X className="w-4 h-4" />
        <span>{cancelLabel}</span>
      </button>
    </div>
  );
};
